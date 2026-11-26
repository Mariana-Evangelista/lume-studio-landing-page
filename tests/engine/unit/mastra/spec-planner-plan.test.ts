import { describe, expect, it, vi } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import {
  buildCompactPlanningPrompt,
  buildPlanningPrompt,
  planTasks,
  type SpecPlanner,
} from "../../../../src/mastra/workflows/steps/spec-planner-plan";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const CHANGE_ID = "add-acme-landing";

const VALID_RESPONSE = JSON.stringify({
  changeId: CHANGE_ID,
  tasks: [
    {
      id: "T1",
      title: "Build the hero slice",
      description: "Build the hero section from the design manifest.",
      agent: "astro-builder",
      sectionId: "hero",
      files: { owned: ["src/components/hero/Hero.astro"], readOnly: [] },
      acceptance: ["The hero renders"],
      behaviors: [],
      skills: [],
      quality: [],
      dependsOn: [],
    },
  ],
});

function spec(): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

function plannerReturning(text: string): SpecPlanner & { generate: ReturnType<typeof vi.fn> } {
  return { generate: vi.fn(async () => ({ text })) } as unknown as SpecPlanner & {
    generate: ReturnType<typeof vi.fn>;
  };
}

describe("buildPlanningPrompt", () => {
  it("asks for JSON only and forbids tool use", () => {
    const prompt = buildPlanningPrompt(spec(), CHANGE_ID);

    expect(prompt).toContain("Do not call tools");
    expect(prompt).toContain(CHANGE_ID);
    expect(prompt).toContain('"tasks"');
    expect(prompt).toContain('"hero"');
    expect(prompt).toContain('"features"');
  });
});

describe("buildCompactPlanningPrompt", () => {
  it("keeps the section graph without the full spec payload", () => {
    const full = buildPlanningPrompt(spec(), CHANGE_ID);
    const compact = buildCompactPlanningPrompt(spec(), CHANGE_ID);

    expect(compact.length).toBeLessThan(full.length);
    expect(compact).toContain("PageSpec v2 summary");
    expect(compact).toContain('"hero"');
    expect(compact).toContain("Do not call tools");
  });
});

describe("planTasks", () => {
  it("returns the tasks from the first valid answer", async () => {
    const planner = plannerReturning(VALID_RESPONSE);
    const createPlanner = vi.fn(() => planner);

    const tasks = await planTasks(createPlanner, spec(), CHANGE_ID);

    expect(createPlanner).toHaveBeenCalledTimes(1);
    expect(tasks.changeId).toBe(CHANGE_ID);
    expect(tasks.tasks[0]?.id).toBe("T1");
    expect(tasks.tasks[0]?.agent).toBe("astro-builder");
  });

  it("retries with the compact prompt when the first answer has no JSON", async () => {
    const failing = plannerReturning("What I gathered: only prose, no JSON here.");
    const succeeding = plannerReturning(VALID_RESPONSE);
    const planners = [failing, succeeding];
    const createPlanner = vi.fn(() => planners.shift() ?? succeeding);

    const tasks = await planTasks(createPlanner, spec(), CHANGE_ID);

    expect(createPlanner).toHaveBeenCalledTimes(2);
    const retryPrompt = succeeding.generate.mock.calls[0]?.[0] as string;
    expect(retryPrompt).toContain("PageSpec v2 summary");
    expect(tasks.tasks).toHaveLength(1);
  });

  it("reports both failed attempts", async () => {
    const planner = plannerReturning("no json");
    const createPlanner = vi.fn(() => planner);

    await expect(planTasks(createPlanner, spec(), CHANGE_ID)).rejects.toThrow(
      /\[full PageSpec\][\s\S]*\[PageSpec summary\]/,
    );
    expect(createPlanner).toHaveBeenCalledTimes(2);
  });
});

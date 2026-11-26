import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import { EngineFailureError } from "../../../../src/engine/failures/failure";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import { buildTaskPlan } from "../../../../src/engine/planner/task-plan";
import { planTasks } from "../../../../src/mastra/workflows/steps/spec-planner-plan";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const CHANGE_ID = "add-acme-landing";

function spec(): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

describe("buildTaskPlan", () => {
  it("builds a deterministic landing plan from the PageSpec", () => {
    const tasks = buildTaskPlan(spec(), CHANGE_ID);

    expect(tasks.changeId).toBe(CHANGE_ID);
    expect(tasks.tasks.map((task) => task.id)).toEqual([
      "01-foundation",
      "02-hero",
      "03-features",
      "04-seo-assets-404",
      "05-e2e-and-gates",
      "06-cro-review",
    ]);
    expect(tasks.tasks[1]).toMatchObject({
      agent: "astro-builder",
      pageId: "home",
      sectionId: "hero",
      dependsOn: ["01-foundation"],
    });
    expect(tasks.tasks[1]?.files.owned).toContain("src/components/sections/hero/**");
    expect(tasks.tasks[4]).toMatchObject({
      agent: "qa-reviewer",
      dependsOn: ["01-foundation", "02-hero", "03-features", "04-seo-assets-404"],
    });
    expect(tasks.tasks[5]).toMatchObject({
      agent: "cro-auditor",
      dependsOn: ["05-e2e-and-gates"],
    });
    for (const task of tasks.tasks) {
      expect(task.files.owned.length).toBeGreaterThan(0);
      expect(task.files.owned.join(" ")).not.toContain("src/engine/");
      expect(task.files.owned.join(" ")).not.toContain("package.json");
    }
  });

  it("adds the Sanity task only when the integration exists", () => {
    const withSanity = structuredClone(spec());
    withSanity.integrations.sanity = {
      projectId: "project",
      dataset: "production",
      apiVersion: "2026-01-01",
      readTokenEnv: "SANITY_READ_TOKEN",
      writeTokenEnv: "SANITY_WRITE_TOKEN",
      previewSecretEnv: "SANITY_PREVIEW_SECRET",
      preview: { mode: "off", route: "/preview" },
    };
    withSanity.libraries.allowed = [...withSanity.libraries.allowed, "@sanity/client"];

    const tasks = buildTaskPlan(withSanity, CHANGE_ID);
    const sanity = tasks.tasks.find((task) => task.agent === "sanity-integrator");

    expect(sanity).toBeDefined();
    expect(sanity?.dependsOn).toContain("01-foundation");
    expect(sanity?.dependsOn).toContain("04-seo-assets-404");
    expect(tasks.tasks.at(-1)?.agent).toBe("cro-auditor");
  });

  it("fails before worktree creation when a section has no usable copy", () => {
    const broken = structuredClone(spec());
    const hero = broken.content.sections.find((section) => section.id === "hero");
    if (hero) {
      delete hero.copyKey;
    }

    expect(() => buildTaskPlan(broken, CHANGE_ID)).toThrow(EngineFailureError);
    expect(() => buildTaskPlan(broken, CHANGE_ID)).toThrow(/no copyKey and no inline copy/);
  });
});

describe("planTasks", () => {
  it("uses the deterministic planner", async () => {
    const tasks = await planTasks(spec(), CHANGE_ID);

    expect(tasks.tasks[0]?.id).toBe("01-foundation");
    expect(tasks.tasks.every((task) => task.status === "pending")).toBe(true);
  });
});

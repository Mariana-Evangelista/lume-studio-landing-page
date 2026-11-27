import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import { buildTaskPlan } from "../../../../src/engine/planner/task-plan";
import {
  reconcileTaskPlan,
  validateTaskPlanAgainstSpec,
} from "../../../../src/engine/planner/task-plan-validation";
import type { PageSpecV2, TasksFile } from "../../../../src/engine/schemas";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const CHANGE_ID = "add-acme-landing";

function spec(): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

describe("validateTaskPlanAgainstSpec", () => {
  it("accepts the deterministic plan", () => {
    const pageSpec = spec();
    const tasks = buildTaskPlan(pageSpec, CHANGE_ID);

    expect(validateTaskPlanAgainstSpec(pageSpec, tasks)).toEqual([]);
  });

  it("reports stale section tasks, copy keys and section order", () => {
    const pageSpec = spec();
    const tasks = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const sectionTasks = tasks.tasks.filter((task) => task.sectionId !== "global");
    const first = sectionTasks[0]!;
    const second = sectionTasks[1]!;

    first.sectionId = "features";
    second.sectionId = "hero";
    first.acceptance = ["No copy key here."];

    const issues = validateTaskPlanAgainstSpec(pageSpec, tasks).map((issue) => issue.message);

    expect(issues.join("\n")).toContain("does not match PageSpec");
    expect(issues.join("\n")).toContain("does not reference the PageSpec copy key");
  });

  it("reports an extra section task that is not in the PageSpec", () => {
    const pageSpec = spec();
    const tasks = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const hero = tasks.tasks.find((task) => task.sectionId === "hero")!;

    tasks.tasks.push({ ...hero, id: "99-stale-section", sectionId: "legacy-cta" });

    const issues = validateTaskPlanAgainstSpec(pageSpec, tasks).map((issue) => issue.message);
    expect(issues.join("\n")).toContain("does not match PageSpec");
  });

  it("rejects stale section ranges in task text", () => {
    const pageSpec = spec();
    const tasks = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    tasks.tasks[0]!.description = "Build sections 0..11 for the page.";

    expect(validateTaskPlanAgainstSpec(pageSpec, tasks).map((issue) => issue.message)).toContain(
      "Task text contains a stale section range; task content must come from the PageSpec.",
    );
  });

  it("keeps auditors on their single report file", () => {
    const pageSpec = spec();
    const tasks = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const audit = tasks.tasks.find((task) => task.agent === "seo-auditor")!;
    audit.files.owned = ["src/pages/404.astro"];

    expect(validateTaskPlanAgainstSpec(pageSpec, tasks).map((issue) => issue.message)).toContain(
      'Auditor task "06-seo-audit" must own only ".workflow/seo-report.json".',
    );
  });
});

describe("reconcileTaskPlan", () => {
  it("regenerates a stale pending plan from the PageSpec", () => {
    const pageSpec = spec();
    const expected = buildTaskPlan(pageSpec, CHANGE_ID);
    const stale: TasksFile = {
      changeId: CHANGE_ID,
      tasks: [
        {
          ...expected.tasks[0]!,
          id: "01-old-foundation",
          status: "in_progress",
          sectionId: "global",
        },
      ],
    };

    const result = reconcileTaskPlan(pageSpec, CHANGE_ID, stale, expected);

    expect(result.regenerated).toBe(true);
    expect(result.tasks.tasks[0]?.id).toBe("01-foundation");
    expect(result.tasks.tasks.every((task) => task.status === "pending")).toBe(true);
  });

  it("refuses to replace a stale plan that already has completed work", () => {
    const pageSpec = spec();
    const expected = buildTaskPlan(pageSpec, CHANGE_ID);
    const stale = structuredClone(expected);
    stale.tasks[0]!.status = "done";
    stale.tasks[1]!.sectionId = "legacy-section";

    const result = reconcileTaskPlan(pageSpec, CHANGE_ID, stale, expected);

    expect(result.regenerated).toBe(false);
    expect(result.issues.length).toBeGreaterThan(0);
  });
});

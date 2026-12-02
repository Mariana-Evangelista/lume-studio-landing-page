import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import { buildTaskPlan } from "../../../../src/engine/planner/task-plan";
import {
  reconcileTaskPlan,
  validateTaskPlanAgainstSpec,
} from "../../../../src/engine/planner/task-plan-validation";
import type { PageSpecV2, TasksFile, WorkflowTask } from "../../../../src/engine/schemas";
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
      `Auditor task "${audit.id}" must own only ".workflow/seo-report.json".`,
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

  it("updates pending task definitions while preserving done work", () => {
    const pageSpec = spec();
    const existing = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    existing.tasks[0]!.status = "done";
    const pending = existing.tasks.find((task) => task.status === "pending")!;
    pending.files.owned = ["src/components/sections/legacy/**"];

    const expected = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    expected.tasks.find((task) => task.id === pending.id)!.files.owned = [
      "src/components/sections/modern/**",
    ];

    const result = reconcileTaskPlan(pageSpec, CHANGE_ID, existing, expected);

    expect(result.regenerated).toBe(true);
    expect(result.tasks.tasks[0]?.status).toBe("done");
    expect(result.tasks.tasks[0]?.acceptance).toEqual(existing.tasks[0]?.acceptance);
    expect(result.tasks.tasks.find((task) => task.id === pending.id)?.files.owned).toEqual([
      "src/components/sections/modern/**",
    ]);
  });

  it("preserves the in-progress status of an updated task", () => {
    const pageSpec = spec();
    const existing = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const task = existing.tasks[1]!;
    task.status = "in_progress";
    task.files.owned = ["src/components/sections/legacy/**"];

    const expected = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    expected.tasks.find((candidate) => candidate.id === task.id)!.files.owned = [
      "src/components/sections/new/**",
    ];

    const result = reconcileTaskPlan(pageSpec, CHANGE_ID, existing, expected);
    const updated = result.tasks.tasks.find((candidate) => candidate.id === task.id);

    expect(result.regenerated).toBe(true);
    expect(updated?.status).toBe("in_progress");
    expect(updated?.files.owned).toEqual(["src/components/sections/new/**"]);
  });

  it("adds new pending globals and drops removed pending globals", () => {
    const pageSpec = spec();
    const existing = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const e2e = existing.tasks.find((task) => task.id.includes("e2e"))!;
    existing.tasks = existing.tasks.filter((task) => task.id !== e2e.id);
    const orphan: WorkflowTask = { ...e2e, id: "99-orphan", status: "pending" };
    existing.tasks.push(orphan);

    const expected = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const extra: WorkflowTask = { ...e2e, id: "00-extra", status: "pending" };
    expected.tasks.push(extra);

    const result = reconcileTaskPlan(pageSpec, CHANGE_ID, existing, expected);
    const ids = result.tasks.tasks.map((task) => task.id);

    expect(result.regenerated).toBe(true);
    expect(ids).toContain("00-extra");
    expect(ids).not.toContain("99-orphan");
  });

  it("keeps completed tasks removed from the new plan", () => {
    const pageSpec = spec();
    const existing = structuredClone(buildTaskPlan(pageSpec, CHANGE_ID));
    const orphan: WorkflowTask = { ...existing.tasks[0]!, id: "99-legacy", status: "done" };
    existing.tasks.push(orphan);

    const result = reconcileTaskPlan(
      pageSpec,
      CHANGE_ID,
      existing,
      buildTaskPlan(pageSpec, CHANGE_ID),
    );

    expect(result.tasks.tasks.map((task) => task.id)).toContain("99-legacy");
  });

  it("does not rewrite an unchanged plan", () => {
    const pageSpec = spec();
    const plan = buildTaskPlan(pageSpec, CHANGE_ID);

    const result = reconcileTaskPlan(pageSpec, CHANGE_ID, plan, structuredClone(plan));

    expect(result.regenerated).toBe(false);
    expect(result.tasks).toBe(plan);
  });
});

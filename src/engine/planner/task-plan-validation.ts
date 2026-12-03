import { CANONICAL_INDEX_PAGE_ID } from "../normalizers/page-spec-v2";
import type { PageSpecV2 } from "../schemas/page-spec-v2";
import type { TasksFile, WorkflowTask } from "../schemas/workflow-task";
import { auditorReportPath, isAuditorAgent } from "./task-scope";

export type TaskPlanIssue = {
  path: string;
  message: string;
};

function pageTargets(spec: PageSpecV2): Array<{
  pageId: string;
  sections: PageSpecV2["content"]["sections"];
}> {
  if (spec.content.pages.length > 0) {
    return spec.content.pages.map((page) => ({ pageId: page.id, sections: page.sections }));
  }

  return [{ pageId: CANONICAL_INDEX_PAGE_ID, sections: spec.content.sections }];
}

function expectedSectionPairs(spec: PageSpecV2): string[] {
  return pageTargets(spec).flatMap((page) =>
    [...page.sections]
      .sort((first, second) => first.order - second.order)
      .map((section) => `${page.pageId}:${section.id}`),
  );
}

function actualSectionPairs(tasks: TasksFile): string[] {
  return tasks.tasks
    .filter((task) => task.sectionId && task.sectionId !== "global")
    .map((task) => `${task.pageId ?? ""}:${task.sectionId}`);
}

function taskText(task: WorkflowTask): string {
  return [task.id, task.title, task.description, ...task.acceptance].join("\n");
}

/**
 * Verifies that an existing task file still describes the PageSpec exactly:
 * page ids, section ids, section order, copy keys and auditor ownership.
 */
export function validateTaskPlanAgainstSpec(spec: PageSpecV2, tasks: TasksFile): TaskPlanIssue[] {
  const issues: TaskPlanIssue[] = [];
  const pages = pageTargets(spec);
  const pageIds = new Set(pages.map((page) => page.pageId));
  const expected = expectedSectionPairs(spec);
  const actual = actualSectionPairs(tasks);

  if (expected.join(",") !== actual.join(",")) {
    issues.push({
      path: "tasks",
      message: `Task section order [${actual.join(", ")}] does not match PageSpec [${expected.join(", ")}].`,
    });
  }

  for (const task of tasks.tasks) {
    if (task.pageId && !pageIds.has(task.pageId)) {
      issues.push({
        path: `tasks.${task.id}.pageId`,
        message: `Task references unknown page "${task.pageId}".`,
      });
    }
    if (task.pageId === "home") {
      issues.push({
        path: `tasks.${task.id}.pageId`,
        message: `Task must use the canonical page id "${CANONICAL_INDEX_PAGE_ID}" instead of "home".`,
      });
    }
    if (/\b0\.\.11\b/i.test(taskText(task))) {
      issues.push({
        path: `tasks.${task.id}`,
        message:
          "Task text contains a stale section range; task content must come from the PageSpec.",
      });
    }
    if (isAuditorAgent(task.agent)) {
      const reportPath = auditorReportPath(task.agent);
      if (!reportPath || task.files.owned.length !== 1 || task.files.owned[0] !== reportPath) {
        issues.push({
          path: `tasks.${task.id}.files.owned`,
          message: `Auditor task "${task.id}" must own only "${reportPath ?? ".workflow/report.json"}".`,
        });
      }
    }
  }

  for (const page of pages) {
    if (!tasks.tasks.some((task) => task.pageId === page.pageId)) {
      issues.push({
        path: `tasks.${page.pageId}`,
        message: `Page "${page.pageId}" has no task.`,
      });
    }
    for (const section of page.sections) {
      const matches = tasks.tasks.filter(
        (task) => task.pageId === page.pageId && task.sectionId === section.id,
      );
      if (matches.length !== 1) {
        issues.push({
          path: `tasks.${page.pageId}.${section.id}`,
          message: `Section "${page.pageId}:${section.id}" has ${matches.length} tasks; exactly one is required.`,
        });
        continue;
      }
      if (
        section.copyKey &&
        !matches[0]!.acceptance.some((acceptance) => acceptance.includes(section.copyKey!))
      ) {
        issues.push({
          path: `tasks.${matches[0]!.id}.acceptance`,
          message: `Task does not reference the PageSpec copy key "${section.copyKey}".`,
        });
      }
    }
  }

  if (spec.integrations.sanity) {
    const text = tasks.tasks.map(taskText).join("\n");
    const adminTask = tasks.tasks.find((task) =>
      task.files.owned.some((pattern) => pattern.includes("src/pages/admin")),
    );

    if (spec.acceptance.routes.includes("/admin")) {
      issues.push({
        path: "acceptance.routes",
        message: "/admin is a private route and must not be listed in acceptance.routes.",
      });
    }
    if (!adminTask) {
      issues.push({
        path: "tasks",
        message: 'Sanity is enabled but no task owns the mandatory "/admin" route.',
      });
    } else {
      const acceptance = adminTask.acceptance.join("\n");
      if (!/\/admin/.test(acceptance)) {
        issues.push({
          path: `tasks.${adminTask.id}.acceptance`,
          message: "The Studio task must explicitly require /admin.",
        });
      }
      if (!/studio/i.test(acceptance)) {
        issues.push({
          path: `tasks.${adminTask.id}.acceptance`,
          message: "The Studio task must explicitly require the embedded Studio.",
        });
      }
      if (!/noindex/i.test(acceptance)) {
        issues.push({
          path: `tasks.${adminTask.id}.acceptance`,
          message: "The Studio task must require noindex on /admin.",
        });
      }
      if (!/suppress/i.test(acceptance) || !/studio route/i.test(acceptance)) {
        issues.push({
          path: `tasks.${adminTask.id}.acceptance`,
          message: "The Studio task must suppress the Studio route injected by @sanity/astro.",
        });
      }
      if (!/initialValue/i.test(acceptance) || !/static-data/i.test(acceptance)) {
        issues.push({
          path: `tasks.${adminTask.id}.acceptance`,
          message: "The Studio task must seed the document from src/static-data.",
        });
      }
    }
    if (!text.includes("resolvePreviewSiteContent")) {
      issues.push({
        path: "tasks",
        message: "Sanity is enabled but no task wires the preview route through the preview-only resolver.",
      });
    }
    if (spec.integrations.sanity.publicContent === "published" && !/published/i.test(text)) {
      issues.push({
        path: "tasks",
        message: "publicContent is published but no task reads the published document.",
      });
    }
  }

  if (spec.deployment.pipeline === "github-actions") {
    const pipelineTask = tasks.tasks.find((task) => task.id.includes("-production-pipeline"));

    if (!pipelineTask) {
      issues.push({
        path: "tasks",
        message: "deployment.pipeline is github-actions but no task owns the production pipeline.",
      });
    } else {
      const acceptance = pipelineTask.acceptance.join("\n");
      const requirements: Array<[RegExp, string]> = [
        [/repository_dispatch/i, "The pipeline task must trigger on repository_dispatch."],
        [/prebuilt/i, "The pipeline task must deploy the prebuilt output."],
        [/concurrency/i, "The pipeline task must configure a concurrency group."],
        [/productionBranch/i, "The pipeline task must reference deployment.productionBranch."],
      ];
      for (const [pattern, message] of requirements) {
        if (!pattern.test(acceptance)) {
          issues.push({ path: `tasks.${pipelineTask.id}.acceptance`, message });
        }
      }
    }

    if (spec.integrations.sanity) {
      const statusTask = tasks.tasks.find((task) => task.id.includes("-editorial-status"));
      if (!statusTask) {
        issues.push({
          path: "tasks",
          message: "Sanity with a production pipeline requires an editorial status task.",
        });
      } else if (!/deploymentStatus/i.test(statusTask.acceptance.join("\n"))) {
        issues.push({
          path: `tasks.${statusTask.id}.acceptance`,
          message: "The editorial status task must own the deploymentStatus document.",
        });
      }
    }
  }

  return issues;
}

export type ReconcileTaskPlanResult = {
  tasks: TasksFile;
  regenerated: boolean;
  issues: TaskPlanIssue[];
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([first], [second]) =>
      first.localeCompare(second),
    );
    return `{${entries
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function taskContent(task: WorkflowTask): string {
  const clone: Record<string, unknown> = { ...task };
  delete clone.status;
  return canonical(clone);
}

/**
 * Reuses a matching plan, regenerates a stale plan while no work has completed,
 * and otherwise merges plan changes into the tasks that are still open. Done
 * tasks are never rewritten, so completed and reviewed work stays untouched.
 */
export function reconcileTaskPlan(
  spec: PageSpecV2,
  _changeId: string,
  existing: TasksFile | undefined,
  expected: TasksFile,
): ReconcileTaskPlanResult {
  if (!existing) {
    return { tasks: expected, regenerated: true, issues: [] };
  }

  const issues = validateTaskPlanAgainstSpec(spec, existing);
  if (issues.length > 0) {
    if (existing.tasks.some((task) => task.status === "done")) {
      return { tasks: existing, regenerated: false, issues };
    }

    return {
      tasks: {
        ...expected,
        tasks: expected.tasks.map((task) => ({ ...task, status: "pending" })),
      },
      regenerated: true,
      issues,
    };
  }

  const existingById = new Map(existing.tasks.map((task) => [task.id, task]));
  const expectedIds = new Set(expected.tasks.map((task) => task.id));
  const merged: WorkflowTask[] = [];
  let changed = false;

  for (const expectedTask of expected.tasks) {
    const current = existingById.get(expectedTask.id);

    if (current?.status === "done") {
      merged.push(current);
      continue;
    }

    const next: WorkflowTask = { ...expectedTask, status: current?.status ?? "pending" };
    if (!current || taskContent(current) !== taskContent(next)) {
      changed = true;
    }
    merged.push(next);
  }

  for (const current of existing.tasks) {
    if (expectedIds.has(current.id)) continue;
    if (current.status === "done") {
      merged.push(current);
      continue;
    }
    changed = true;
  }

  if (!changed) {
    return { tasks: existing, regenerated: false, issues: [] };
  }

  return { tasks: { ...existing, tasks: merged }, regenerated: true, issues: [] };
}

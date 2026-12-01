import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { EngineFailureError } from "../../../engine/failures/failure";
import { restoreArchivedChange } from "../../../engine/lifecycles/openspec-change";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";
import { readPrototypeBehaviorOwners } from "../../../engine/planner/behavior-owners";
import { DesignManifestSchema, type DesignManifest } from "../../../engine/schemas/design-manifest";
import type { PageSpecV2 } from "../../../engine/schemas/page-spec-v2";
import { buildTaskPlan } from "../../../engine/planner/task-plan";
import {
  reconcileTaskPlan,
  validateTaskPlanAgainstSpec,
} from "../../../engine/planner/task-plan-validation";
import {
  persistAndPublishTaskState,
  readTasksFile,
  writeTasksFile,
  writeTasksMarkdown,
} from "../tasks";
import { planDesignManifests } from "./design-manifest-plan";

const execAsync = promisify(exec);

async function readDesignManifests(spec: PageSpecV2): Promise<Record<string, DesignManifest>> {
  const manifests: Record<string, DesignManifest> = {};

  for (const target of planDesignManifests(spec)) {
    const path = join(process.cwd(), target.manifestPath);
    if (!existsSync(path)) continue;

    try {
      manifests[target.pageId] = DesignManifestSchema.parse(
        JSON.parse(await readFile(path, "utf8")),
      );
    } catch (error) {
      console.warn(
        `⚠️  [create-change] Ignoring unreadable design manifest ${target.manifestPath}: ${(error as Error).message}`,
      );
    }
  }

  return manifests;
}

export const createChangeStep = createStep({
  id: "create-change",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  retries: 0,
  execute: async ({ inputData }) => {
    const normalized = normalizePageSpec(inputData.pageSpec);
    if (!normalized.success) {
      throw new EngineFailureError({
        gate: "page-spec",
        summary: `Invalid PageSpec: ${normalized.errors.map((error) => error.message).join("; ")}`,
      });
    }

    const spec = normalized.data;
    const changeId = `add-${inputData.projectId}-${spec.project.siteType}`;
    const changeDir = join(process.cwd(), "openspec", "changes", changeId);
    const tasksPath = join(changeDir, "tasks.json");

    if (spec.designReference.type === "prototype") {
      const missingManifests = planDesignManifests(spec)
        .map((target) => target.manifestPath)
        .filter((manifestPath) => !existsSync(join(process.cwd(), manifestPath)));
      if (missingManifests.length > 0) {
        throw new EngineFailureError({
          gate: "design-manifest",
          summary: [
            "Canonical design manifests are missing before the worktree is created:",
            ...missingManifests.map((manifestPath) => `- ${manifestPath}`),
          ].join("\n"),
        });
      }
    }

    const expectedTasks = buildTaskPlan(spec, changeId, {
      manifests: await readDesignManifests(spec),
      behaviorOwners: await readPrototypeBehaviorOwners({ spec, root: process.cwd() }),
    });
    const structuralIssues = validateTaskPlanAgainstSpec(spec, expectedTasks);
    if (structuralIssues.length > 0) {
      throw new EngineFailureError({
        gate: "tasks",
        summary: [
          "The generated task plan does not match the PageSpec:",
          ...structuralIssues.map((issue) => `- [${issue.path}] ${issue.message}`),
        ].join("\n"),
      });
    }

    if (!(await fileExists(tasksPath))) {
      await restoreArchivedChange(changeId, changeDir, join(process.cwd(), "openspec", "changes"));
    }

    if (await fileExists(tasksPath)) {
      let existing: Awaited<ReturnType<typeof readTasksFile>>;
      try {
        existing = await readTasksFile(changeDir);
      } catch (error) {
        throw new EngineFailureError({
          gate: "tasks",
          summary: `Existing tasks for ${changeId} are invalid: ${(error as Error).message}`,
          cause: error,
        });
      }

      const reconciled = reconcileTaskPlan(spec, changeId, existing, expectedTasks);

      if (reconciled.issues.length > 0 && !reconciled.regenerated) {
        throw new EngineFailureError({
          gate: "tasks",
          summary: [
            `Existing tasks for ${changeId} no longer match the PageSpec and completed work is present.`,
            ...reconciled.issues.map((issue) => `- [${issue.path}] ${issue.message}`),
            "Archive or repair the change before rerunning the engine.",
          ].join("\n"),
        });
      }

      if (reconciled.regenerated) {
        console.warn(
          `♻️ [create-change] Regenerated stale tasks for ${changeId} from the PageSpec.`,
        );
        await writeTasksFile(changeDir, reconciled.tasks);
        await writeTasksMarkdown(changeDir, reconciled.tasks);
        await persistAndPublishTaskState(
          process.cwd(),
          changeDir,
          `chore(workflow): resync ${changeId}`,
        );
      }

      const finalIssues = validateTaskPlanAgainstSpec(spec, reconciled.tasks);
      if (finalIssues.length > 0) {
        throw new EngineFailureError({
          gate: "tasks",
          summary: finalIssues.map((issue) => `- [${issue.path}] ${issue.message}`).join("\n"),
        });
      }

      return { ...inputData, changeId, taskId: reconciled.tasks.tasks[0]?.id ?? "pending" };
    }

    const tasks = expectedTasks;
    if (tasks.tasks.length === 0) {
      throw new EngineFailureError({
        gate: "tasks",
        summary: "The deterministic task planner returned no tasks.",
      });
    }

    try {
      await execAsync(`openspec new change ${changeId}`, { cwd: process.cwd() });
    } catch (error) {
      const message = (error as Error).message;
      if (!message.includes("already exists")) {
        throw error;
      }
      console.warn(`Change ${changeId} already exists; continuing.`);
    }

    await mkdir(changeDir, { recursive: true });
    await writeTasksFile(changeDir, tasks);
    await writeTasksMarkdown(changeDir, tasks);
    await persistAndPublishTaskState(process.cwd(), changeDir, `chore(workflow): plan ${changeId}`);

    return { ...inputData, changeId, taskId: tasks.tasks[0]?.id ?? "pending" };
  },
});

async function fileExists(path: string): Promise<boolean> {
  try {
    const { access } = await import("node:fs/promises");
    await access(path);
    return true;
  } catch {
    return false;
  }
}

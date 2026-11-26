import { exec } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { restoreArchivedChange } from "../../../engine/lifecycles/openspec-change";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";
import { createSpecPlanner } from "../../agents/spec-planner";
import { persistTaskState, readTasksFile, writeTasksFile, writeTasksMarkdown } from "../tasks";
import { planTasks } from "./spec-planner-plan";

const execAsync = promisify(exec);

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
  retries: 2,
  execute: async ({ inputData }) => {
    const normalized = normalizePageSpec(inputData.pageSpec);
    if (!normalized.success) {
      throw new Error(`Invalid PageSpec: ${normalized.errors.map((error) => error.message).join("; ")}`);
    }

    const spec = normalized.data;
    const changeId = `add-${inputData.projectId}-${spec.project.siteType}`;
    const changeDir = join(process.cwd(), "openspec", "changes", changeId);
    const tasksPath = join(changeDir, "tasks.json");

    if (!(await fileExists(tasksPath))) {
      await restoreArchivedChange(
        changeId,
        changeDir,
        join(process.cwd(), "openspec", "changes"),
      );
    }

    if (await fileExists(tasksPath)) {
      const tasks = await readTasksFile(changeDir);
      return { ...inputData, changeId, taskId: tasks.tasks[0]?.id ?? "pending" };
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

    const tasks = await planTasks(createSpecPlanner, spec, changeId);
    if (tasks.tasks.length === 0) {
      throw new Error("The spec planner returned no tasks.");
    }

    await mkdir(changeDir, { recursive: true });
    await writeTasksFile(changeDir, tasks);
    await writeTasksMarkdown(changeDir, tasks);
    await persistTaskState(
      process.cwd(),
      changeDir,
      `chore(workflow): plan ${changeId}`,
    );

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

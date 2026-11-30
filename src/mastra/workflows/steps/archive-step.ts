import { createStep } from "@mastra/core/workflows";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { constants } from "node:fs";
import { z } from "zod";
import { getTaskRunRepository } from "../../../engine/registry";
import { persistAndPublishArchive, readTasksFile } from "../tasks";
import { cleanupRunWorktree } from "./cleanup-run";

const execAsync = promisify(exec);

async function cleanupRunWorktreeSafely(runId: string): Promise<void> {
  try {
    await cleanupRunWorktree(runId);
  } catch (error: unknown) {
    console.warn(`⚠️ Worktree cleanup failed for ${runId}: ${(error as Error).message}`);
  }
}

export const archiveStep = createStep({
  id: "archive-openspec",
  inputSchema: z.object({
    runId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
  retries: 3,
  execute: async ({ inputData }) => {
    if (inputData.status !== "completed") {
      return {
        runId: inputData.runId,
        status: inputData.status,
        commitSha: inputData.commitSha,
      };
    }

    const repo = getTaskRunRepository();
    const run = repo.findById(inputData.runId);
    if (!run) {
      throw new Error(`TaskRun not found: ${inputData.runId}`);
    }

    const changePath = join(process.cwd(), "openspec", "changes", run.changeId);

    try {
      let hasPendingTasks = false;
      try {
        const tasks = await readTasksFile(changePath);
        hasPendingTasks = tasks.tasks.some((task) => task.status !== "done");
      } catch (error: unknown) {
        hasPendingTasks = true;
        console.warn(
          `⚠️ [archive] Could not read tasks for "${run.changeId}": ${(error as Error).message}`,
        );
      }

      if (hasPendingTasks) {
        console.warn(`⏭️ [archive] Pending tasks remain. Archiving will run after the final task.`);
        repo.updateStatus(inputData.runId, "completed", { commitSha: inputData.commitSha });
        await cleanupRunWorktreeSafely(inputData.runId);
        return {
          runId: inputData.runId,
          status: "completed" as const,
          commitSha: inputData.commitSha,
        };
      }

      await access(changePath, constants.F_OK);
      await execAsync(`openspec archive "${run.changeId}"`, {
        cwd: process.cwd(),
      });
      console.warn(`✅ [archive] Change "${run.changeId}" archived.`);
    } catch (err) {
      const error = err as NodeJS.ErrnoException;
      if (error.code === "ENOENT") {
        console.warn(
          `⚠️ [archive] Change "${run.changeId}" has already been archived. Skipping command.`,
        );
      } else {
        throw err;
      }
    }

    await persistAndPublishArchive(process.cwd(), run.changeId);

    repo.updateStatus(inputData.runId, "completed", {
      commitSha: inputData.commitSha,
    });
    await cleanupRunWorktreeSafely(inputData.runId);

    return {
      runId: inputData.runId,
      status: "completed" as const,
      commitSha: inputData.commitSha,
    };
  },
});

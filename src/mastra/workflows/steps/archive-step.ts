import { createStep } from "@mastra/core/workflows";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { access, readFile } from "node:fs/promises";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { cleanupWorktree } from "../../../engine/lifecycles/cleanup-worktree";
import { join } from "node:path";
import { constants } from "node:fs";
import { z } from "zod";
import { getTaskRunRepository } from "../../../engine/registry";

const execAsync = promisify(exec);

async function cleanupRunWorktree(runId: string): Promise<void> {
  try {
    const { adapter } = await createWorktreeAdapter();
    await cleanupWorktree(runId, adapter, getTaskRunRepository());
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
    const tasksPath = join(changePath, "tasks.md");

    try {
      let hasPendingTasks = false;
      try {
        const content = await readFile(tasksPath, "utf-8");
        hasPendingTasks = /^[-*]\s+\[\s*\]/m.test(content);
      } catch {
        hasPendingTasks = false;
      }

      if (hasPendingTasks) {
        console.warn(`⏭️ [archive] Ainda há tasks pendentes. O arquivamento será feito apenas na última task.`);
        repo.updateStatus(inputData.runId, "completed", { commitSha: inputData.commitSha });
        await cleanupRunWorktree(inputData.runId);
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
        console.warn(`⚠️ [archive] Change "${run.changeId}" has already been archived. Skipping command.`);
      } else {
        throw err;
      }
    }

    repo.updateStatus(inputData.runId, "completed", {
      commitSha: inputData.commitSha,
    });
    await cleanupRunWorktree(inputData.runId);

    return {
      runId: inputData.runId,
      status: "completed" as const,
      commitSha: inputData.commitSha,
    };
  },
});
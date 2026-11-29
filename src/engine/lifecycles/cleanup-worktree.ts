import { existsSync } from "node:fs";
import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { WorktreeAdapter } from "../adapters/worktree-adapter";
import type { TaskRunRepository } from "../persistence/task-run-repository";

export type CleanupOptions = {
  preserveLogs?: boolean;
  artifactsDir?: string;
};

/** Statuses that are safe to clean: the PR has merged or the task completed. */
const CLEANUP_READY_STATUSES = new Set(["merged", "completed"]);

export async function cleanupWorktree(
  runId: string,
  adapter: WorktreeAdapter,
  repo: TaskRunRepository,
  options: CleanupOptions = {},
): Promise<void> {
  const { preserveLogs = true, artifactsDir = "data/artifacts" } = options;

  const run = repo.findById(runId);
  if (!run) {
    throw new Error(`TaskRun not found: ${runId}`);
  }

  if (!CLEANUP_READY_STATUSES.has(run.status)) {
    throw new Error(
      `Cleanup is only permitted after merge or completion. Current status: "${run.status}".`,
    );
  }

  if (!existsSync(run.worktreePath)) {
    console.warn(`ℹ️ Worktree already removed: ${run.worktreePath}`);
    return;
  }

  if (preserveLogs) {
    const destination = join(artifactsDir, runId);
    await mkdir(destination, { recursive: true });

    const pathsToPreserve = [
      ".workflow",
      "playwright-report",
      "test-results",
      "logs",
    ];

    for (const relativePath of pathsToPreserve) {
      const source = join(run.worktreePath, relativePath);
      const target = join(destination, relativePath);
      try {
        await cp(source, target, { recursive: true });
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
          console.warn(`⚠️ Failed to preserve ${relativePath}: ${(err as Error).message}`);
        }
      }
    }
  }

  try {
    await adapter.remove(run.worktreePath);
  } catch (error: unknown) {
    console.warn(`⚠️ Failed to remove worktree: ${(error as Error).message}`);
  }

  if (existsSync(run.worktreePath)) {
    await rm(run.worktreePath, { recursive: true, force: true });
  }

  console.warn(`✅ Removed Worktree: ${run.worktreePath}`);
  if (preserveLogs) {
    console.warn(`📦 Artifacts preserved in: ${join(artifactsDir, runId)}`);
  }
}

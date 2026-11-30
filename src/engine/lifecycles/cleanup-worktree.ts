import { existsSync } from "node:fs";
import { cp, mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import type { WorktreeAdapter } from "../adapters/worktree-adapter";
import type { TaskRunRepository } from "../persistence/task-run-repository";

export type CleanupOptions = {
  preserveLogs?: boolean;
  artifactsDir?: string;
};

/** Statuses that are safe to clean: the PR has merged or the task completed. */
const CLEANUP_READY_STATUSES = new Set(["merged", "completed"]);

const REMOVE_ATTEMPTS = 2;
const REMOVE_RETRY_DELAY_MS = 500;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function removeWorktreeDirectory(worktreePath: string): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= REMOVE_ATTEMPTS; attempt += 1) {
    try {
      await rm(worktreePath, {
        recursive: true,
        force: true,
        maxRetries: 1,
        retryDelay: 200,
      });
      return;
    } catch (error: unknown) {
      lastError = error;
      if (attempt < REMOVE_ATTEMPTS) {
        await wait(REMOVE_RETRY_DELAY_MS * attempt);
      }
    }
  }

  const quarantinePath = `${worktreePath}.delete-${Date.now()}`;
  try {
    await rename(worktreePath, quarantinePath);
  } catch {
    throw new Error(
      `Could not remove worktree "${worktreePath}": ${(lastError as Error).message}`,
    );
  }

  try {
    await rm(quarantinePath, {
      recursive: true,
      force: true,
      maxRetries: 1,
      retryDelay: 200,
    });
  } catch (error: unknown) {
    console.warn(
      `⚠️ Worktree moved to "${quarantinePath}" but the directory is locked: ${(error as Error).message}`,
    );
  }
}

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
    if (adapter.prune) {
      try {
        await adapter.prune();
      } catch (error: unknown) {
        console.warn(`⚠️ Failed to prune worktree metadata: ${(error as Error).message}`);
      }
    }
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
    try {
      await removeWorktreeDirectory(run.worktreePath);
    } catch (error: unknown) {
      console.warn(
        `⚠️ Worktree directory left for later cleanup: ${(error as Error).message}`,
      );
    }
  }

  if (adapter.prune) {
    try {
      await adapter.prune();
    } catch (error: unknown) {
      console.warn(`⚠️ Failed to prune worktree metadata: ${(error as Error).message}`);
    }
  }

  if (!existsSync(run.worktreePath)) {
    console.warn(`✅ Removed Worktree: ${run.worktreePath}`);
  }
  if (preserveLogs) {
    console.warn(`📦 Artifacts preserved in: ${join(artifactsDir, runId)}`);
  }
}

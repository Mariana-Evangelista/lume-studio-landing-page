import { mkdir, cp } from "node:fs/promises";
import { join } from "node:path";
import type { WorktreeAdapter } from "../adapters/worktree-adapter";
import type { TaskRunRepository } from "../persistence/task-run-repository";

export type CleanupOptions = {
  preserveLogs?: boolean;
  artifactsDir?: string;
};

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

  if (run.status !== "completed") {
    throw new Error(
      `Cleanup is only permitted after completion. Current status: "${run.status}".`,
    );
  }

  if (preserveLogs) {
    const destination = join(artifactsDir, runId);
    await mkdir(destination, { recursive: true });

    const pathsToPreserve = [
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

  await adapter.remove(run.worktreePath);

  console.warn(`✅ Removed Worktree: ${run.worktreePath}`);
  if (preserveLogs) {
    console.warn(`📦 Artifacts preserved in: ${join(artifactsDir, runId)}`);
  }
}
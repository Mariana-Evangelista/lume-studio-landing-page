import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { cleanupWorktree } from "../../../engine/lifecycles/cleanup-worktree";
import { getTaskRunRepository } from "../../../engine/registry";

export async function cleanupRunWorktree(runId: string): Promise<void> {
  const { adapter } = await createWorktreeAdapter();
  await cleanupWorktree(runId, adapter, getTaskRunRepository(), {
    preserveLogs: process.env.WORKFLOW_PRESERVE_ARTIFACTS !== "false",
    artifactsDir: process.env.WORKFLOW_ARTIFACTS_DIR ?? "data/artifacts",
  });
}

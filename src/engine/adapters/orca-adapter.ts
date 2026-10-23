import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { WorktreeAdapter, WorktreeCreateInput, WorktreeCreateResult } from "./worktree-adapter";

const execFileAsync = promisify(execFile);

type OrcaWorktreeCreateJson = {
  worktree: {
    path: string;
    branch: string;
    baseRef?: string;
  };
};

export class OrcaAdapter implements WorktreeAdapter {
  async create(input: WorktreeCreateInput): Promise<WorktreeCreateResult> {
    try {
      const { stdout } = await execFileAsync("orca", [
        "worktree", "create",
        "--repo", `id:${input.repoId}`,
        "--name", input.name,
        "--branch", input.branch,
        "--base-ref", input.baseRef,
        "--json",
      ]);

      const parsed = JSON.parse(stdout) as OrcaWorktreeCreateJson;

      if (!parsed.worktree?.path || !parsed.worktree?.branch) {
        throw new Error(`Orca returned an unexpected JSON response: ${stdout}`);
      }

      return {
        worktreePath: parsed.worktree.path,
        branch: parsed.worktree.branch,
        baseRef: parsed.worktree.baseRef ?? input.baseRef,
      };
    } catch (err) {
      throw new Error(
        `Failed to create worktree via Orca (optional mode USE_ORCA=true). ` +
        `Make sure the Orca application is running and the CLI is properly installed. ` +
        `Details: ${(err as Error).message}`,
        { cause: err },
      );
    }
  }

  async remove(worktreePath: string): Promise<void> {
    try {
      await execFileAsync("orca", [
        "worktree", "rm",
        "--worktree", `path:${worktreePath}`,
        "--force", "--json",
      ]);
    } catch (err) {
      throw new Error(
        `Failed to remove worktree via Orca. ` +
        `Details: ${(err as Error).message}`,
        { cause: err },
      );
    }
  }
}
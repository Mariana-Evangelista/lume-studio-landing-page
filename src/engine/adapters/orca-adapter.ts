import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  WorktreeAdapter,
  WorktreeCreateInput,
  WorktreeCreateResult,
} from "./worktree-adapter";

const execFileAsync = promisify(execFile);

type OrcaWorktreeCreateJson = {
  ok: boolean;
  result?: {
    worktree?: {
      path?: string;
      branch?: string;
      baseRef?: string;
    };
  };
  error?: {
    code?: string;
    message?: string;
  };
};

function normalizeRef(ref: string | undefined): string {
  if (!ref) return "";
  return ref
    .replace(/^refs\/heads\//, "")
    .replace(/^refs\/remotes\/[^/]+\//, "");
}

export class OrcaAdapter implements WorktreeAdapter {
  async create(input: WorktreeCreateInput): Promise<WorktreeCreateResult> {
    if (!input.repoId) {
      throw new Error(
        "OrcaAdapter.create requires a repoId. " +
          "Set ORCA_REPO_ID in your .env file or register the repository with Orca " +
          "(`orca repo add --path <path>` and then `orca repo list --json`).",
      );
    }

    try {
      const args = [
        "worktree",
        "create",
        "--repo",
        `id:${input.repoId}`,
        "--name",
        input.name,
        "--base",
        input.baseRef,
      ];

      if (input.branch.trim()) {
        args.push("--branch", input.branch.trim());
      }

      args.push("--json");

      const { stdout } = await execFileAsync("orca", args);

      const parsed = JSON.parse(stdout) as OrcaWorktreeCreateJson;

      if (!parsed.ok) {
        throw new Error(
          `Orca returned ok:false: ${parsed.error?.code ?? "unknown"} — ${parsed.error?.message ?? ""}`,
        );
      }

      const worktree = parsed.result?.worktree;
      if (!worktree?.path || !worktree?.branch) {
        throw new Error(
          `Orca returned JSON without worktree.path/worktree.branch: ${stdout}`,
        );
      }

      const requestedBranch = normalizeRef(input.branch);
      const requestedBase = normalizeRef(input.baseRef);
      const actualBranch = normalizeRef(worktree.branch);
      const actualBase = normalizeRef(worktree.baseRef);

      if (requestedBranch && actualBranch !== requestedBranch) {
        throw new Error(
          `Orca created branch "${actualBranch}" but the workflow requires "${requestedBranch}". ` +
            "Orca must honor --branch/--base for the engine to track the task branch.",
        );
      }

      if (requestedBase && actualBase && actualBase !== requestedBase) {
        throw new Error(
          `Orca created the worktree from "${actualBase}" but the workflow requires "${requestedBase}". ` +
            "Orca must honor --branch/--base for the engine to track the base ref.",
        );
      }

      return {
        worktreePath: worktree.path,
        branch: actualBranch,
        baseRef: requestedBase || actualBase || input.baseRef,
      };
    } catch (err) {
      throw new Error(
        `Failed to create a worktree via Orca (optional mode USE_ORCA=true). ` +
          `Make sure the Orca application is running and the repository is registered. ` +
          `Details: ${(err as Error).message}`,
        { cause: err },
      );
    }
  }

  async remove(worktreePath: string): Promise<void> {
    try {
      await execFileAsync("orca", [
        "worktree",
        "rm",
        "--worktree",
        `path:${worktreePath}`,
        "--force",
        "--json",
      ]);
    } catch (err) {
      throw new Error(
        `Failed to remove the worktree via Orca. ` +
          `Details: ${(err as Error).message}`,
        { cause: err },
      );
    }
  }
}
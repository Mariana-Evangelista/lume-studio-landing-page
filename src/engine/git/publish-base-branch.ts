import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GitExecutor } from "./base-ref";
import { isWorkflowOwnedPath, normalizeGitPath } from "./workflow-paths";

const execFileAsync = promisify(execFile);

export type PublishMode = "state" | "always" | "false";

export type PublishReason =
  | "disabled"
  | "branch-mismatch"
  | "fetch-failed"
  | "up-to-date"
  | "non-workflow-commits"
  | "push-failed";

export type PublishResult = {
  pushed: boolean;
  reason?: PublishReason;
  detail?: string;
  commits?: number;
};

const defaultGit: GitExecutor = async (args, cwd) => {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
};

function commandDetail(error: unknown): string {
  const value = error as { stdout?: string; stderr?: string; message?: string };
  const raw = value.stderr || value.stdout || value.message || "unknown git error";
  return (
    raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "unknown git error"
  );
}

export function isCommitRef(ref: string, source?: string): boolean {
  return source === "env" && /^[0-9a-f]{7,40}$/i.test(ref);
}

export function resolvePublishMode(env: NodeJS.ProcessEnv = process.env): PublishMode {
  const value = env.WORKFLOW_PUSH_STATE?.trim().toLowerCase();
  if (value === "false" || value === "off" || value === "0") {
    return "false";
  }
  if (value === "always" || value === "all") {
    return "always";
  }
  return "state";
}

export type PublishBaseBranchOptions = {
  repoRoot: string;
  branch: string;
  mode?: PublishMode;
  env?: NodeJS.ProcessEnv;
  git?: GitExecutor;
};

export async function publishBaseBranch(options: PublishBaseBranchOptions): Promise<PublishResult> {
  const mode = options.mode ?? resolvePublishMode(options.env);
  if (mode === "false") {
    return { pushed: false, reason: "disabled" };
  }

  const git = options.git ?? defaultGit;
  const current = await git(["symbolic-ref", "--short", "HEAD"], options.repoRoot).catch(
    () => null,
  );

  if (current !== options.branch) {
    return {
      pushed: false,
      reason: "branch-mismatch",
      detail: current ?? "detached HEAD",
    };
  }

  try {
    await git(["fetch", "origin", options.branch], options.repoRoot);
  } catch (error) {
    return { pushed: false, reason: "fetch-failed", detail: commandDetail(error) };
  }

  let commits: number;
  try {
    const output = await git(
      ["rev-list", "--count", `origin/${options.branch}..HEAD`],
      options.repoRoot,
    );
    commits = Number.parseInt(output, 10);
  } catch (error) {
    return { pushed: false, reason: "fetch-failed", detail: commandDetail(error) };
  }

  if (!Number.isFinite(commits) || commits === 0) {
    return { pushed: false, reason: "up-to-date" };
  }

  if (mode === "state") {
    const output = await git(
      ["log", "--format=", "--name-only", `origin/${options.branch}..HEAD`],
      options.repoRoot,
    ).catch(() => "");
    const files = output.split(/\r?\n/).map(normalizeGitPath).filter(Boolean);
    const foreign = files.filter((file) => !isWorkflowOwnedPath(file));

    if (foreign.length > 0) {
      return {
        pushed: false,
        reason: "non-workflow-commits",
        detail: [...new Set(foreign)].slice(0, 5).join(", "),
        commits,
      };
    }
  }

  try {
    await git(["push", "origin", `HEAD:refs/heads/${options.branch}`], options.repoRoot);
  } catch (error) {
    return {
      pushed: false,
      reason: "push-failed",
      detail: commandDetail(error),
      commits,
    };
  }

  return { pushed: true, commits };
}

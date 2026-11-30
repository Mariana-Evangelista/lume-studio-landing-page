import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { commandDetail } from "./command-detail";

const execFileAsync = promisify(execFile);

export type WorktreePublishReason = "up-to-date" | "branch-mismatch" | "push-failed";

export type WorktreePublishResult = {
  pushed: boolean;
  reason?: WorktreePublishReason;
  detail?: string;
};

export type PublishWorktreeBranchOptions = {
  worktreePath: string;
  branch: string;
};

async function git(
  worktreePath: string,
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  const { stdout, stderr } = await execFileAsync("git", args, {
    cwd: worktreePath,
    maxBuffer: 10 * 1024 * 1024,
  });
  return { stdout, stderr };
}

export async function publishWorktreeBranch(
  options: PublishWorktreeBranchOptions,
): Promise<WorktreePublishResult> {
  const current = await git(options.worktreePath, ["symbolic-ref", "--short", "HEAD"])
    .then((result) => result.stdout.trim())
    .catch(() => null);

  if (current !== options.branch) {
    return {
      pushed: false,
      reason: "branch-mismatch",
      detail: current ?? "detached HEAD",
    };
  }

  try {
    const { stdout, stderr } = await git(options.worktreePath, [
      "push",
      "-u",
      "origin",
      `HEAD:refs/heads/${options.branch}`,
    ]);

    if (/everything up-to-date/i.test(`${stdout}\n${stderr}`)) {
      return { pushed: false, reason: "up-to-date" };
    }

    return { pushed: true };
  } catch (error) {
    return { pushed: false, reason: "push-failed", detail: commandDetail(error) };
  }
}

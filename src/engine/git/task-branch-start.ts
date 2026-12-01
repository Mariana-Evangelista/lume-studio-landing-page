import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { commandDetail } from "./command-detail";

const execFileAsync = promisify(execFile);

export type PullRequestState = "OPEN" | "CLOSED" | "MERGED";

export type PullRequestSummary = {
  number: number;
  state: PullRequestState;
  url: string;
  headRefOid: string;
};

export type ListPullRequests = (branch: string, repoRoot: string) => Promise<PullRequestSummary[]>;

export type BranchStart = {
  ref: string;
  reused: boolean;
  ahead: number;
};

export type ResolveTaskBranchStartOptions = {
  repoRoot: string;
  branch: string;
  baseRef: string;
  isCommitBase?: boolean;
  listPullRequests?: ListPullRequests;
};

async function git(repoRoot: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd: repoRoot,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout.trim();
}

async function listPullRequestsViaGh(
  branch: string,
  repoRoot: string,
): Promise<PullRequestSummary[]> {
  const { stdout } = await execFileAsync(
    "gh",
    ["pr", "list", "--head", branch, "--state", "all", "--json", "number,state,url,headRefOid"],
    { cwd: repoRoot },
  );
  return JSON.parse(stdout) as PullRequestSummary[];
}

async function remoteBranchExists(repoRoot: string, branch: string): Promise<boolean> {
  try {
    const output = await git(repoRoot, ["ls-remote", "--heads", "origin", branch]);
    return output.length > 0;
  } catch (error) {
    throw new Error(`Could not inspect the remote branch "${branch}": ${commandDetail(error)}`, {
      cause: error,
    });
  }
}

async function deleteRemoteBranch(repoRoot: string, branch: string): Promise<void> {
  try {
    await git(repoRoot, ["push", "origin", "--delete", branch]);
  } catch (error) {
    throw new Error(
      `Could not remove the stale remote branch "${branch}": ${commandDetail(error)}`,
      { cause: error },
    );
  }
}

export async function resolveTaskBranchStart(
  options: ResolveTaskBranchStartOptions,
): Promise<BranchStart> {
  if (options.isCommitBase) {
    return { ref: options.baseRef, reused: false, ahead: 0 };
  }

  if (!(await remoteBranchExists(options.repoRoot, options.branch))) {
    return { ref: options.baseRef, reused: false, ahead: 0 };
  }

  let pullRequests: PullRequestSummary[];
  try {
    pullRequests = await (options.listPullRequests ?? listPullRequestsViaGh)(
      options.branch,
      options.repoRoot,
    );
  } catch (error) {
    throw new Error(
      `Could not check existing pull requests for branch "${options.branch}": ${commandDetail(error)}`,
      { cause: error },
    );
  }

  const open = pullRequests.find((pullRequest) => pullRequest.state === "OPEN");
  if (open) {
    throw new Error(
      `Branch "${options.branch}" already has open pull request #${open.number} (${open.url}). Merge it and run engine:resume instead.`,
    );
  }

  const merged = pullRequests.find((pullRequest) => pullRequest.state === "MERGED");
  if (merged) {
    let remoteTip: string;
    try {
      remoteTip = await git(options.repoRoot, ["rev-parse", `origin/${options.branch}`]);
    } catch (error) {
      throw new Error(
        `Could not resolve the remote tip of "${options.branch}": ${commandDetail(error)}`,
        { cause: error },
      );
    }

    if (merged.headRefOid === remoteTip) {
      throw new Error(
        `Branch "${options.branch}" was already merged in pull request #${merged.number}. ` +
          `Remove it with "git push origin --delete ${options.branch}" before rerunning this task.`,
      );
    }

    console.warn(
      `⚠️  Ignoring merged pull request #${merged.number} for "${options.branch}" because it points at ${merged.headRefOid}, while the recreated branch is at ${remoteTip}.`,
    );
  }

  let ahead: number;
  try {
    const output = await git(options.repoRoot, [
      "rev-list",
      "--count",
      `${options.baseRef}..origin/${options.branch}`,
    ]);
    ahead = Number.parseInt(output, 10);
  } catch (error) {
    throw new Error(
      `Could not compare "${options.branch}" with "${options.baseRef}": ${commandDetail(error)}`,
      { cause: error },
    );
  }

  if (!Number.isFinite(ahead) || ahead <= 0) {
    await deleteRemoteBranch(options.repoRoot, options.branch);
    return { ref: options.baseRef, reused: false, ahead: 0 };
  }

  return { ref: `origin/${options.branch}`, reused: true, ahead };
}

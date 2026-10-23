import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { PullRequestAdapter, PullRequestResult } from "./pr-adapter";

const execFileAsync = promisify(execFile);

export class GitHubPrAdapter implements PullRequestAdapter {
  async create(input: {
    worktreePath: string; branch: string; baseBranch: string;
    title: string; body: string;
  }): Promise<PullRequestResult> {
    const { stdout } = await execFileAsync("gh", [
      "pr", "create",
      "--base", input.baseBranch,
      "--head", input.branch,
      "--title", input.title,
      "--body", input.body,
      "--json", "number,url,state",
    ], { cwd: input.worktreePath });

    const parsed = JSON.parse(stdout) as PullRequestResult;
    return parsed;
  }

  async getState(input: { worktreePath: string; number: number }): Promise<PullRequestResult> {
    const { stdout } = await execFileAsync("gh", [
      "pr", "view", String(input.number),
      "--json", "number,url,state",
    ], { cwd: input.worktreePath });

    return JSON.parse(stdout) as PullRequestResult;
  }
}
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import type { PullRequestAdapter, PullRequestResult } from "./pr-adapter";

const execFileAsync = promisify(execFile);

export class GitHubPrAdapter implements PullRequestAdapter {
  async create(input: {
    worktreePath: string;
    branch: string;
    baseBranch: string;
    title: string;
    body: string;
  }): Promise<PullRequestResult> {
    const { stdout } = await execFileAsync(
      "gh",
      [
        "pr",
        "create",
        "--base",
        input.baseBranch,
        "--head",
        input.branch,
        "--title",
        input.title,
        "--body",
        input.body,
      ],
      { cwd: input.worktreePath },
    );

    const prUrl = stdout.trim();
    if (!prUrl.startsWith("https://")) {
      throw new Error(`gh pr create returned an unexpected output: ${prUrl}`);
    }

    const prNumber = parseInt(prUrl.split("/").pop() || "0", 10);
    if (isNaN(prNumber) || prNumber === 0) {
      throw new Error(`Could not extract the PR number from the URL: ${prUrl}`);
    }

    return {
      number: prNumber,
      url: prUrl,
      state: "OPEN",
    };
  }

  async getState(input: {
    worktreePath: string;
    number: number;
  }): Promise<PullRequestResult> {
    const cwd = existsSync(input.worktreePath) ? input.worktreePath : process.cwd();
    const { stdout } = await execFileAsync(
      "gh",
      ["pr", "view", String(input.number), "--json", "number,url,state"],
      { cwd },
    );

    return JSON.parse(stdout) as PullRequestResult;
  }
}

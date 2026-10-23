import { createTool } from "@mastra/core/tools";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export const createPullRequestTool = createTool({
  id: "create-pull-request",
  description:
    "Creates a PR if one does not already exist for the branch. Idempotent: if a PR already exists (open or merged), returns it instead of creating a duplicate.",
  inputSchema: z.object({
    worktreePath: z.string(),
    branch: z.string(),
    baseBranch: z.string(),
    title: z.string(),
    body: z.string(),
  }),
  outputSchema: z.object({
    number: z.number(),
    url: z.string(),
    state: z.enum(["OPEN", "MERGED", "CLOSED"]),
    created: z.boolean(), 
  }),
  execute: async (inputData) => {
    const { worktreePath, branch, baseBranch, title, body } = inputData;

    const { stdout: listStdout } = await execFileAsync(
      "gh",
      ["pr", "list", "--head", branch, "--state", "all", "--json", "number,url,state"],
      { cwd: worktreePath },
    );

    const existing = JSON.parse(listStdout) as Array<{
      number: number;
      url: string;
      state: string;
    }>;

    if (existing.length > 0) {
      const pr = existing[0];
      return {
        number: pr.number,
        url: pr.url,
        state: pr.state as "OPEN" | "MERGED" | "CLOSED",
        created: false,
      };
    }

    const { stdout: createStdout } = await execFileAsync(
      "gh",
      [
        "pr", "create",
        "--base", baseBranch,
        "--head", branch,
        "--title", title,
        "--body", body,
        "--json", "number,url,state",
      ],
      { cwd: worktreePath },
    );

    const created = JSON.parse(createStdout) as {
      number: number;
      url: string;
      state: string;
    };

    return {
      number: created.number,
      url: created.url,
      state: created.state as "OPEN" | "MERGED" | "CLOSED",
      created: true,
    };
  },
});
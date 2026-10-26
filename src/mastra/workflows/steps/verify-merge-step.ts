import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";
import { getMergeCommitSha } from "../../../engine/git/get-merge-commit-sha";
import type { PullRequestAdapter } from "../../../engine/adapters/pr-adapter";
import type { TaskRunRepository } from "../../../engine/persistence/task-run-repository";

type VerifyMergeInput = {
  runId: string;
  prNumber: number;
  prUrl: string;
};

type VerifyMergeDeps = {
  prAdapter: PullRequestAdapter;
  repo: TaskRunRepository;
  getMergeSha: (prNumber: number, cwd: string) => Promise<string | null>;
};

export type VerifyMergeResult =
  | { runId: string; status: "merged"; commitSha: string }
  | { runId: string; status: "not-merged" };

export async function verifyMergeLogic(
  input: VerifyMergeInput,
  deps: VerifyMergeDeps,
): Promise<VerifyMergeResult> {
  const run = deps.repo.findById(input.runId);
  if (!run) {
    throw new Error(`TaskRun not found: ${input.runId}`);
  }

  const state = await deps.prAdapter.getState({
    worktreePath: run.worktreePath,
    number: input.prNumber,
  });

  if (state.state !== "MERGED") {
    deps.repo.updateStatus(input.runId, "awaiting-review", {
      lastError: `approved-but-not-merged (state=${state.state})`,
    });
    return { runId: input.runId, status: "not-merged" };
  }

  const commitSha = await deps.getMergeSha(input.prNumber, run.worktreePath);
  if (!commitSha) {
    deps.repo.updateStatus(input.runId, "awaiting-review", {
      lastError: "merged-without-commit-sha",
    });
    return { runId: input.runId, status: "not-merged" };
  }

  deps.repo.updateStatus(input.runId, "merged", { commitSha });
  return { runId: input.runId, status: "merged", commitSha };
}

export const verifyMergeStep = createStep({
  id: "verify-merge",
  inputSchema: z.object({
    runId: z.string(),
    prNumber: z.number(),
    prUrl: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["merged", "not-merged"]),
    commitSha: z.string().optional(),
  }),
  retries: 3,
  execute: async ({ inputData }) =>
    verifyMergeLogic(inputData, {
      prAdapter: getPrAdapter(),
      repo: getTaskRunRepository(),
      getMergeSha: getMergeCommitSha,
    }),
});
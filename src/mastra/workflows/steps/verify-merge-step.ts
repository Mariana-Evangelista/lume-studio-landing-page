import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";
import { getMergeCommitSha } from "../../../engine/git/get-merge-commit-sha";
import { cleanupWorktree } from "../../../engine/lifecycles/cleanup-worktree";
import type { PullRequestAdapter } from "../../../engine/adapters/pr-adapter";
import type { TaskRunRepository } from "../../../engine/persistence/task-run-repository";

type VerifyMergeInput = {
  runId: string;
  prNumber?: number;
  prUrl?: string;
  completedWithoutPr?: boolean;
  changeId: string;
  taskId: string;
};

type VerifyMergeDeps = {
  prAdapter: PullRequestAdapter;
  repo: TaskRunRepository;
  getMergeSha: (prNumber: number, cwd: string) => Promise<string | null>;
  /** Removes the task worktree after a merge. Optional so it can be mocked. */
  cleanup?: (runId: string) => Promise<void>;
};

export type VerifyMergeResult =
  | { runId: string; status: "merged"; commitSha: string; changeId: string; taskId: string }
  | {
      runId: string;
      status: "not-merged";
      prState: "OPEN" | "MERGED";
      changeId: string;
      taskId: string;
      commitSha?: undefined;
    };

export async function verifyMergeLogic(
  input: VerifyMergeInput,
  deps: VerifyMergeDeps,
): Promise<VerifyMergeResult> {
  const run = deps.repo.findById(input.runId);
  if (!run) {
    throw new Error(`TaskRun not found: ${input.runId}`);
  }

  if (input.completedWithoutPr) {
    if (deps.cleanup) {
      try {
        await deps.cleanup(input.runId);
      } catch (error) {
        console.warn(
          `⚠️ [verify-merge] Could not remove the worktree after completion: ${(error as Error).message}`,
        );
        deps.repo.update(input.runId, {
          lastError: `worktree-cleanup-failed: ${(error as Error).message}`,
        });
      }
    }

    return {
      runId: input.runId,
      status: "merged",
      commitSha: run.commitSha ?? "no-commit",
      changeId: input.changeId,
      taskId: input.taskId,
    };
  }

  if (input.prNumber === undefined || !input.prUrl) {
    throw new Error(`Pull request data is required for run ${input.runId}.`);
  }

  const state = await deps.prAdapter.getState({
    worktreePath: run.worktreePath,
    number: input.prNumber,
  });

  if (state.state === "CLOSED") {
    deps.repo.updateStatus(input.runId, "failed", {
      lastError: "pr-closed-without-merge",
    });
    throw new Error(
      `PR #${input.prNumber} (${input.prUrl}) was closed without merging. ` +
        `The task cannot be completed from branch "${run.branch}". ` +
        "Reopen the PR or open a new PR from the same branch, then resume.",
    );
  }

  if (state.state === "OPEN") {
    deps.repo.updateStatus(input.runId, "awaiting-review", {
      lastError: "awaiting-merge (PR is still open)",
    });
    return {
      runId: input.runId,
      status: "not-merged",
      prState: "OPEN",
      changeId: input.changeId,
      taskId: input.taskId,
    };
  }

  const commitSha = await deps.getMergeSha(input.prNumber, run.worktreePath);
  if (!commitSha) {
    deps.repo.updateStatus(input.runId, "awaiting-review", {
      lastError: "merged-without-commit-sha",
    });
    return {
      runId: input.runId,
      status: "not-merged",
      prState: "MERGED",
      changeId: input.changeId,
      taskId: input.taskId,
    };
  }

  deps.repo.updateStatus(input.runId, "merged", {
    commitSha,
    lastError: null,
  });

  if (deps.cleanup) {
    try {
      await deps.cleanup(input.runId);
    } catch (error) {
      console.warn(
        `⚠️ [verify-merge] Could not remove the worktree after merge: ${(error as Error).message}`,
      );
      deps.repo.update(input.runId, {
        lastError: `worktree-cleanup-failed: ${(error as Error).message}`,
      });
    }
  }

  return {
    runId: input.runId,
    status: "merged",
    commitSha,
    changeId: input.changeId,
    taskId: input.taskId,
  };
}

export const verifyMergeStep = createStep({
  id: "verify-merge",
  inputSchema: z.object({
    runId: z.string(),
    prNumber: z.number().optional(),
    prUrl: z.string().optional(),
    completedWithoutPr: z.boolean().default(false),
    changeId: z.string(),
    taskId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["merged", "not-merged"]),
    commitSha: z.string().optional(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  suspendSchema: z.object({
    reason: z.string(),
    prNumber: z.number(),
    prUrl: z.string(),
    prState: z.enum(["OPEN", "MERGED"]),
    instructions: z.string(),
  }),
  retries: 0,
  execute: async ({ inputData, suspend }) => {
    const repo = getTaskRunRepository();
    const result = await verifyMergeLogic(inputData, {
      prAdapter: getPrAdapter(),
      repo,
      getMergeSha: getMergeCommitSha,
      cleanup: async (runId) => {
        const { adapter } = await createWorktreeAdapter();
        await cleanupWorktree(runId, adapter, repo, {
          preserveLogs: process.env.WORKFLOW_PRESERVE_ARTIFACTS !== "false",
          artifactsDir: process.env.WORKFLOW_ARTIFACTS_DIR ?? "data/artifacts",
        });
      },
    });

    if (result.status === "not-merged") {
      if (inputData.prNumber === undefined || inputData.prUrl === undefined) {
        throw new Error("PR details are missing for a task that still needs review.");
      }
      const message =
        result.prState === "OPEN"
          ? `PR #${inputData.prNumber} is still open. Merge it on GitHub and resume this run; verify-merge will recheck the PR state.`
          : `PR #${inputData.prNumber} is merged but the merge commit is not available yet. Resume this run to recheck.`;

      console.warn(`⏸️ [verify-merge] ${message}`);

      return await suspend({
        reason: "awaiting-merge",
        prNumber: inputData.prNumber,
        prUrl: inputData.prUrl,
        prState: result.prState,
        instructions: message,
      });
    }

    return result;
  },
});

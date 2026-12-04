import { createStep } from "@mastra/core/workflows";
import { existsSync } from "node:fs";
import { z } from "zod";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";
import { getMergeCommitSha } from "../../../engine/git/get-merge-commit-sha";
import { syncRepositoryDependencies } from "../../../engine/worktree/dependency-sync";
import { syncSanityBaseline, type BaselineSyncResult } from "../../../engine/sanity/baseline-sync";
import { cleanupRunWorktree } from "./cleanup-run";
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
  /** Rebuilds the repository node_modules when the merged lockfile changed. */
  syncDependencies?: () => Promise<void>;
  /** Seeds the development Sanity baseline after the Sanity task merges. */
  seedSanityBaseline?: () => Promise<BaselineSyncResult>;
};

async function syncRepositoryAfterRemoval(
  deps: VerifyMergeDeps,
  runId: string,
): Promise<void> {
  if (!deps.syncDependencies) return;

  try {
    await deps.syncDependencies();
  } catch (error: unknown) {
    console.warn(
      `⚠️ [verify-merge] Could not sync the repository dependencies: ${(error as Error).message}`,
    );
    deps.repo.update(runId, {
      lastError: `dependency-sync-failed: ${(error as Error).message}`,
    });
  }
}

async function seedBaselineAfterRemoval(deps: VerifyMergeDeps): Promise<void> {
  if (!deps.seedSanityBaseline) return;

  const result = await deps.seedSanityBaseline();
  if (result.synced) return;
  if (result.reason === "failed") {
    console.warn(`⚠️ [verify-merge] Sanity baseline seed failed: ${result.message}`);
  }
}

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

    await syncRepositoryAfterRemoval(deps, input.runId);
    await seedBaselineAfterRemoval(deps);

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

  const cwd = existsSync(run.worktreePath) ? run.worktreePath : process.cwd();
  const state = await deps.prAdapter.getState({
    worktreePath: cwd,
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

  const commitSha = await deps.getMergeSha(input.prNumber, cwd);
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

  await syncRepositoryAfterRemoval(deps, input.runId);
    await seedBaselineAfterRemoval(deps);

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
      cleanup: cleanupRunWorktree,
      syncDependencies: async () => {
        await syncRepositoryDependencies({ repoRoot: process.cwd() });
      },
      seedSanityBaseline: async () => syncSanityBaseline({ repoRoot: process.cwd() }),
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

import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";

import type { TaskRunRepository } from "../../../src/engine/persistence/task-run-repository";
import type { PullRequestAdapter } from "../../../src/engine/adapters/pr-adapter";
import { verifyMergeLogic } from "../../../src/mastra/workflows/steps/verify-merge-step";

function makeDeps(overrides: {
  state?: "OPEN" | "MERGED" | "CLOSED";
  mergeSha?: string | null;
  run?: { runId: string; worktreePath: string; status: string } | null;
  cleanup?: (runId: string) => Promise<void>;
}) {
  const updateStatus = vi.fn();
  const update = vi.fn();

  const prAdapter: Partial<PullRequestAdapter> = {
    getState: vi.fn().mockResolvedValue({
      number: 1,
      url: "https://github.com/x/y/pull/1",
      state: overrides.state ?? "OPEN",
    }),
  };

  const repo: Partial<TaskRunRepository> = {
    findById: vi.fn().mockReturnValue(overrides.run ?? {
      runId: "r1",
      worktreePath: "/tmp/wt",
      status: "approved",
    }),
    updateStatus,
    update,
  };

  const getMergeSha = vi.fn().mockResolvedValue(overrides.mergeSha ?? null);

  return {
    deps: {
      prAdapter: prAdapter as PullRequestAdapter,
      repo: repo as TaskRunRepository,
      getMergeSha,
      cleanup: overrides.cleanup,
    },
    updateStatus,
    update,
  };
}

const input = {
  runId: "r1",
  prNumber: 1,
  prUrl: "x",
  changeId: "add-example-landing",
  taskId: "task-1-1",
};

describe("verifyMergeLogic", () => {
  it("completes a report-only task without a PR and cleans the worktree", async () => {
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const { deps, updateStatus } = makeDeps({ cleanup });

    const result = await verifyMergeLogic(
      { ...input, prNumber: undefined, prUrl: undefined, completedWithoutPr: true },
      deps,
    );

    expect(result).toEqual({
      runId: "r1",
      status: "merged",
      commitSha: "no-commit",
      changeId: input.changeId,
      taskId: input.taskId,
    });
    expect(cleanup).toHaveBeenCalledWith("r1");
    expect(updateStatus).not.toHaveBeenCalled();
    expect(deps.prAdapter.getState).not.toHaveBeenCalled();
  });

  it("returns not-merged when PR is OPEN so the step can suspend again", async () => {
    const { deps, updateStatus } = makeDeps({ state: "OPEN" });

    const result = await verifyMergeLogic(input, deps);

    expect(result).toEqual({
      runId: "r1",
      status: "not-merged",
      prState: "OPEN",
      changeId: input.changeId,
      taskId: input.taskId,
    });
    expect(updateStatus).toHaveBeenCalledWith(
      "r1",
      "awaiting-review",
      expect.objectContaining({
        lastError: expect.stringContaining("awaiting-merge"),
      }),
    );
  });

  it("returns merged with commit Sha when the PR is MERGED", async () => {
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const { deps, updateStatus } = makeDeps({
      state: "MERGED",
      mergeSha: "abc123",
      cleanup,
    });

    const result = await verifyMergeLogic(input, deps);

    expect(result).toEqual({
      runId: "r1",
      status: "merged",
      commitSha: "abc123",
      changeId: input.changeId,
      taskId: input.taskId,
    });
    expect(updateStatus).toHaveBeenCalledWith("r1", "merged", {
      commitSha: "abc123",
      lastError: null,
    });
    expect(cleanup).toHaveBeenCalledWith("r1");
  });

  it("suspends again when merged without a SHA", async () => {
    const { deps } = makeDeps({ state: "MERGED", mergeSha: null });

    const result = await verifyMergeLogic(input, deps);

    expect(result).toEqual({
      runId: "r1",
      status: "not-merged",
      prState: "MERGED",
      changeId: input.changeId,
      taskId: input.taskId,
    });
  });

  it("uses the repository cwd when the task worktree no longer exists", async () => {
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const { deps } = makeDeps({
      state: "MERGED",
      mergeSha: "abc123",
      cleanup,
      run: {
        runId: "r1",
        worktreePath: join(tmpdir(), "missing-worktree-0cfaf239"),
        status: "approved",
      },
    });

    const result = await verifyMergeLogic(input, deps);

    expect(result.status).toBe("merged");
    expect(deps.prAdapter.getState).toHaveBeenCalledWith({
      worktreePath: process.cwd(),
      number: 1,
    });
    expect(deps.getMergeSha).toHaveBeenCalledWith(1, process.cwd());
  });

  it("fails clearly when the PR was closed without merging", async () => {
    const { deps, updateStatus } = makeDeps({ state: "CLOSED" });

    await expect(verifyMergeLogic(input, deps)).rejects.toThrow(
      /closed without merging/i,
    );
    expect(updateStatus).toHaveBeenCalledWith("r1", "failed", {
      lastError: "pr-closed-without-merge",
    });
  });
});

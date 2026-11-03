import { describe, it, expect, vi } from "vitest";

import type { TaskRunRepository } from "../../../src/engine/persistence/task-run-repository";
import type { PullRequestAdapter } from "../../../src/engine/adapters/pr-adapter";
import { verifyMergeLogic } from "../../../src/mastra/workflows/steps/verify-merge-step";


function makeDeps(overrides: {
  state?: "OPEN" | "MERGED" | "CLOSED";
  mergeSha?: string | null;
  run?: { runId: string; worktreePath: string; status: string } | null;
}) {
  const updateStatus = vi.fn();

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
  };

  const getMergeSha = vi.fn().mockResolvedValue(overrides.mergeSha ?? null);

  return {
    deps: {
      prAdapter: prAdapter as PullRequestAdapter,
      repo: repo as TaskRunRepository,
      getMergeSha,
    },
    updateStatus,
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
  it("returns not-merged when PR is OPEN", async () => {
    const { deps, updateStatus } = makeDeps({ state: "OPEN" });

    const result = await verifyMergeLogic(input, deps);

    expect(result).toEqual({
      runId: "r1",
      status: "not-merged",
      changeId: input.changeId,
      taskId: input.taskId,
    });
    expect(updateStatus).toHaveBeenCalledWith(
      "r1",
      "awaiting-review",
      expect.objectContaining({
        lastError: expect.stringContaining("approved-but-not-merged"),
      }),
    );
  });

  it("returns merged with commit Sha when the PR is MERGED", async () => {
    const { deps, updateStatus } = makeDeps({
      state: "MERGED",
      mergeSha: "abc123",
    });

    const result = await verifyMergeLogic(input, deps);

    expect(result).toEqual({
      runId: "r1",
      status: "merged",
      commitSha: "abc123",
      changeId: input.changeId,
      taskId: input.taskId,
    });
    expect(updateStatus).toHaveBeenCalledWith("r1", "merged", { commitSha: "abc123" });
  });

  it("returns not-merged when merged without a SHA (edge ​​case)", async () => {
    const { deps } = makeDeps({ state: "MERGED", mergeSha: null });

    const result = await verifyMergeLogic(input, deps);

    expect(result).toEqual({
      runId: "r1",
      status: "not-merged",
      changeId: input.changeId,
      taskId: input.taskId,
    });
  });
});
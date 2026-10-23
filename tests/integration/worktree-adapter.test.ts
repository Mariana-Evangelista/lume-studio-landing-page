import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createWorktreeAdapter } from "../../src/engine/adapters/worktree-factory";
import type { WorktreeAdapter } from "../../src/engine/adapters/worktree-adapter";
import {
  PHASE_2_IDENTITY,
  PHASE_2_BRANCH,
  PHASE_2_BASE_REF,
} from "../fixtures/phase-2/identity";

describe("WorktreeAdapter (git worktree default)", () => {
  let adapter: WorktreeAdapter;
  let createdWorktreePath: string | null = null;

  beforeAll(async () => {
    adapter = (await createWorktreeAdapter()).adapter;
  });

  afterAll(async () => {
    if (createdWorktreePath) {
      await adapter.remove(createdWorktreePath).catch(() => {});
    }
  });

  it("create a worktree on the expected branch", async () => {
    const worktree = await adapter.create({
      repoId: "local",
      name: `${PHASE_2_IDENTITY.changeId}-${PHASE_2_IDENTITY.taskId}`,
      baseRef: PHASE_2_BASE_REF,
      branch: PHASE_2_BRANCH,
    });
    createdWorktreePath = worktree.worktreePath;

    expect(worktree.branch).toBe(PHASE_2_BRANCH);
    expect(worktree.baseRef).toBe(PHASE_2_BASE_REF);
  });
});
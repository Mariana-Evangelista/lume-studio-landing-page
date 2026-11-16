import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir } from "node:fs/promises";

import {
  PHASE_2_IDENTITY,
  PHASE_2_BRANCH,
  PHASE_2_BASE_REF,
} from "../fixtures/phase-2/identity";
import type { WorktreeAdapter } from "../../../src/engine/adapters/worktree-adapter";
import { createWorktreeAdapter } from "../../../src/engine/adapters/worktree-factory";

const execFileAsync = promisify(execFile);

async function cleanupBranch(branch: string): Promise<void> {
  try {
    await execFileAsync("git", ["branch", "-D", branch], {
      cwd: process.cwd(),
    });
  } catch {
    void 0;
  }
}

async function cleanupWorktree(path: string): Promise<void> {
  try {
    await execFileAsync("git", ["worktree", "remove", "--force", path], {
      cwd: process.cwd(),
    });
  } catch {
    void 0;
  }
}

describe("WorktreeAdapter (git worktree default)", () => {
  let adapter: WorktreeAdapter;
  let createdWorktreePath: string | null = null;

  beforeAll(async () => {
    process.env.USE_ORCA = "false";

    await mkdir("worktrees", { recursive: true });
    await execFileAsync("git", ["worktree", "prune"], {
      cwd: process.cwd(),
    });
    await cleanupBranch(PHASE_2_BRANCH);

    const result = await createWorktreeAdapter();

    expect(result.kind).toBe("git");
    adapter = result.adapter;
  });

  afterAll(async () => {
    if (createdWorktreePath) {
      await cleanupWorktree(createdWorktreePath);
    }

    await cleanupBranch(PHASE_2_BRANCH);

    await execFileAsync("git", ["worktree", "prune"], {
      cwd: process.cwd(),
    }).catch(() => {});
  });

  it("creates a worktree on the expected branch", async () => {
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
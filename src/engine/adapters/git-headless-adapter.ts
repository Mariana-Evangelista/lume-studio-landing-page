import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { WorktreeAdapter, WorktreeCreateInput, WorktreeCreateResult } from "./worktree-adapter";

const execFileAsync = promisify(execFile);

export class GitHeadlessAdapter implements WorktreeAdapter {
  constructor(
    private readonly repoRoot: string,
    private readonly worktreesRoot: string = join(repoRoot, "worktrees"),
  ) {}

  async create(input: WorktreeCreateInput): Promise<WorktreeCreateResult> {
    await mkdir(this.worktreesRoot, { recursive: true });
    const worktreePath = join(this.worktreesRoot, input.name);

    await execFileAsync("git", [
      "worktree", "add",
      "-b", input.branch,
      worktreePath,
      input.baseRef,
    ], { cwd: this.repoRoot });

    return {
      worktreePath,
      branch: input.branch,
      baseRef: input.baseRef,
    };
  }

  async remove(worktreePath: string): Promise<void> {
    await execFileAsync("git", [
      "worktree", "remove", "--force", worktreePath,
    ], { cwd: this.repoRoot });
  }
}
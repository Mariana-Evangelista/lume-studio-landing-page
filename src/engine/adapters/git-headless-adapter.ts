import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type {
  WorktreeAdapter,
  WorktreeCreateInput,
  WorktreeCreateResult,
} from "./worktree-adapter";

const execFileAsync = promisify(execFile);

export class GitHeadlessAdapter implements WorktreeAdapter {
  constructor(
    private readonly repoRoot: string,
    private readonly worktreesRoot: string = join(repoRoot, "worktrees"),
  ) {}

  async create(input: WorktreeCreateInput): Promise<WorktreeCreateResult> {
    await mkdir(this.worktreesRoot, { recursive: true });
    const worktreePath = join(this.worktreesRoot, input.name);

    if (existsSync(worktreePath)) {
      const currentBranch = await execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        cwd: worktreePath,
      })
        .then(({ stdout }) => stdout.trim())
        .catch(() => undefined);

      if (currentBranch === input.branch) {
        console.warn(
          `♻️  Reusing existing worktree ${worktreePath} on ${input.branch}; uncommitted work is preserved.`,
        );
        return { worktreePath, branch: input.branch, baseRef: input.baseRef };
      }

      throw new Error(
        `Worktree path "${worktreePath}" already exists on branch "${currentBranch ?? "unknown"}" instead of "${input.branch}". Remove it before rerunning this task.`,
      );
    }

    const createCmd = () =>
      execFileAsync("git", ["worktree", "add", "-b", input.branch, worktreePath, input.baseRef], {
        cwd: this.repoRoot,
      });

    try {
      await createCmd();
    } catch (err) {
      const msg = (err as Error).message;

      if (msg.includes("already exists")) {
        console.warn(`⚠️  Branch ${input.branch} already exists. Cleaning up and trying again...`);
        await execFileAsync("git", ["worktree", "prune"], { cwd: this.repoRoot });
        await execFileAsync("git", ["branch", "-D", input.branch], { cwd: this.repoRoot }).catch(
          () => {},
        );
        await createCmd();
      } else {
        throw err;
      }
    }

    return {
      worktreePath,
      branch: input.branch,
      baseRef: input.baseRef,
    };
  }

  async prune(): Promise<void> {
    await execFileAsync("git", ["worktree", "prune"], { cwd: this.repoRoot });
  }

  async remove(worktreePath: string): Promise<void> {
    try {
      await execFileAsync(
        "git",
        ["-c", "core.longpaths=true", "worktree", "remove", "--force", worktreePath],
        { cwd: this.repoRoot, timeout: 15_000, killSignal: "SIGKILL" },
      );
    } catch (error) {
      const message = (error as Error).message;
      if (
        message.includes("is not a working tree") ||
        message.includes("No such file") ||
        message.includes("does not exist")
      ) {
        return;
      }
      throw error;
    }
  }
}

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readHandoffWithGrace } from "../../../../src/mastra/workflows/tasks";

const worktrees: string[] = [];

const VALID_HANDOFF = {
  taskId: "01-foundation",
  status: "done",
  filesChanged: ["src/pages/index.astro"],
  verification: [{ command: "npm run check:code-quality", exitCode: 0 }],
  deviations: [],
  missingSpec: [],
};

async function createWorktree(): Promise<string> {
  const worktree = await mkdtemp(join(tmpdir(), "handoff-grace-"));
  worktrees.push(worktree);
  await mkdir(join(worktree, ".workflow"), { recursive: true });
  return worktree;
}

async function writeHandoff(worktree: string, handoff: unknown): Promise<void> {
  await writeFile(join(worktree, ".workflow", "handoff.json"), JSON.stringify(handoff), "utf8");
}

afterEach(async () => {
  await Promise.all(worktrees.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("readHandoffWithGrace", () => {
  it("waits for a handoff the agent writes after the turn has ended", async () => {
    const worktree = await createWorktree();
    setTimeout(() => {
      writeHandoff(worktree, VALID_HANDOFF).catch(() => undefined);
    }, 20);

    const result = await readHandoffWithGrace(worktree, { attempts: 20, delayMs: 10 });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.taskId).toBe("01-foundation");
  });

  it("fails when the handoff never appears", async () => {
    const worktree = await createWorktree();

    const result = await readHandoffWithGrace(worktree, { attempts: 2, delayMs: 5 });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toBe("handoff.json was not written.");
  });

  it("reports an invalid handoff without waiting for a rewrite", async () => {
    const worktree = await createWorktree();
    await writeHandoff(worktree, { taskId: "01-foundation" });
    const startedAt = Date.now();

    const result = await readHandoffWithGrace(worktree, { attempts: 50, delayMs: 20 });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain("handoff.json is invalid");
    expect(Date.now() - startedAt).toBeLessThan(500);
  });
});

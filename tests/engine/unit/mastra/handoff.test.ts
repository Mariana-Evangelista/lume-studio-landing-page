import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readHandoff } from "../../../../src/mastra/workflows/tasks";

async function worktreeWithHandoff(handoff: unknown): Promise<string> {
  const worktree = await mkdtemp(join(tmpdir(), "handoff-"));
  await mkdir(join(worktree, ".workflow"), { recursive: true });
  await writeFile(
    join(worktree, ".workflow", "handoff.json"),
    JSON.stringify(handoff),
    "utf8",
  );
  return worktree;
}

describe("readHandoff", () => {
  it("reports the verification field path when exitCode is missing", async () => {
    const worktree = await worktreeWithHandoff({
      taskId: "05-about-classes",
      status: "done",
      filesChanged: ["src/components/sections/about-classes/index.astro"],
      verification: [{ command: "npm run check:code-quality" }],
    });

    const result = await readHandoff(worktree);

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain("verification.0.exitCode");
  });
});

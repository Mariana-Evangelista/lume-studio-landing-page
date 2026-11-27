import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ensureAgentWorkspace } from "../../../../src/mastra/workflows/tasks";

async function createSkill(root: string, skill: string, content: string): Promise<void> {
  const directory = join(root, ".opencode", "skills", skill);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "SKILL.md"), content, "utf8");
}

describe("ensureAgentWorkspace", () => {
  it("keeps worktree agents and skills instead of overwriting them", async () => {
    const source = await mkdtemp(join(tmpdir(), "agent-workspace-source-"));
    const worktree = await mkdtemp(join(tmpdir(), "agent-workspace-target-"));
    try {
      await mkdir(join(source, ".opencode", "agents"), { recursive: true });
      await writeFile(
        join(source, ".opencode", "agents", "astro-builder.md"),
        "source agent\n",
        "utf8",
      );
      await createSkill(source, "astro-production", "source skill\n");
      await createSkill(source, "workflow-handoff", "source handoff\n");

      await mkdir(join(worktree, ".opencode", "agents"), { recursive: true });
      await writeFile(
        join(worktree, ".opencode", "agents", "astro-builder.md"),
        "worktree agent\r\n",
        "utf8",
      );
      await createSkill(worktree, "astro-production", "worktree skill\r\n");

      await ensureAgentWorkspace(source, worktree, ["workflow-handoff"]);

      expect(
        await readFile(join(worktree, ".opencode", "agents", "astro-builder.md"), "utf8"),
      ).toBe("worktree agent\r\n");
      expect(
        await readFile(
          join(worktree, ".opencode", "skills", "astro-production", "SKILL.md"),
          "utf8",
        ),
      ).toBe("worktree skill\r\n");
      expect(
        await readFile(
          join(worktree, ".opencode", "skills", "workflow-handoff", "SKILL.md"),
          "utf8",
        ),
      ).toBe("source handoff\n");
    } finally {
      await rm(source, { recursive: true, force: true });
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("copies agents and skills when the worktree does not have them", async () => {
    const source = await mkdtemp(join(tmpdir(), "agent-workspace-source-"));
    const worktree = await mkdtemp(join(tmpdir(), "agent-workspace-target-"));
    try {
      await mkdir(join(source, ".opencode", "agents"), { recursive: true });
      await writeFile(
        join(source, ".opencode", "agents", "qa-reviewer.md"),
        "source reviewer\n",
        "utf8",
      );
      await createSkill(source, "workflow-handoff", "source handoff\n");
      await mkdir(join(worktree, ".opencode"), { recursive: true });

      await ensureAgentWorkspace(source, worktree, ["workflow-handoff"]);

      expect(await readFile(join(worktree, ".opencode", "agents", "qa-reviewer.md"), "utf8")).toBe(
        "source reviewer\n",
      );
      expect(
        await readFile(
          join(worktree, ".opencode", "skills", "workflow-handoff", "SKILL.md"),
          "utf8",
        ),
      ).toBe("source handoff\n");
    } finally {
      await rm(source, { recursive: true, force: true });
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("does not create skill directories for unavailable skills", async () => {
    const source = await mkdtemp(join(tmpdir(), "agent-workspace-source-"));
    const worktree = await mkdtemp(join(tmpdir(), "agent-workspace-target-"));
    try {
      await mkdir(join(source, ".opencode", "agents"), { recursive: true });
      await mkdir(join(worktree, ".opencode"), { recursive: true });

      await ensureAgentWorkspace(source, worktree, ["missing-skill"]);

      expect(existsSync(join(worktree, ".opencode", "skills", "missing-skill"))).toBe(false);
    } finally {
      await rm(source, { recursive: true, force: true });
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

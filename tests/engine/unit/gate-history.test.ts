import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  clearGateError,
  readGateErrors,
  writeGateError,
} from "../../../src/mastra/workflows/tasks";

const worktrees: string[] = [];

async function createWorktreePath(): Promise<string> {
  const worktree = await mkdtemp(join(tmpdir(), "gate-history-"));
  worktrees.push(worktree);
  return worktree;
}

afterEach(async () => {
  await Promise.all(worktrees.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("gate error history", () => {
  it("keeps the latest error and the full attempt history", async () => {
    const worktree = await createWorktreePath();

    const first = {
      gate: "handoff",
      summary: "handoff.json was not written.",
      artifacts: [],
      source: "workflow" as const,
      attempt: 1,
    };
    const second = {
      gate: "implement",
      command: "npm run lint",
      summary: "Unexpected any.",
      artifacts: [],
      source: "code" as const,
      attempt: 2,
    };

    expect(await writeGateError(worktree, first)).toHaveLength(1);
    const history = await writeGateError(worktree, second);

    expect(history).toHaveLength(2);
    expect(history.map((error) => error.gate)).toEqual(["handoff", "implement"]);
    expect(history[1]).toMatchObject({
      gate: "implement",
      command: "npm run lint",
      source: "code",
      attempt: 2,
    });

    const latest = JSON.parse(
      await readFile(join(worktree, ".workflow", "gate-error.json"), "utf8"),
    );
    expect(latest.gate).toBe("implement");

    const persisted = JSON.parse(
      await readFile(join(worktree, ".workflow", "gate-errors.json"), "utf8"),
    );
    expect(persisted).toHaveLength(2);
    expect(persisted[0].gate).toBe("handoff");
    expect(persisted[1].gate).toBe("implement");
    expect(await readGateErrors(worktree)).toEqual(history);
  });

  it("clears the latest error and the history", async () => {
    const worktree = await createWorktreePath();
    await writeGateError(worktree, {
      gate: "handoff",
      summary: "handoff.json was not written.",
      artifacts: [],
      source: "workflow",
    });

    await clearGateError(worktree);

    expect(await readGateErrors(worktree)).toEqual([]);
    await expect(
      readFile(join(worktree, ".workflow", "gate-error.json"), "utf8"),
    ).rejects.toThrow();
    await expect(
      readFile(join(worktree, ".workflow", "gate-errors.json"), "utf8"),
    ).rejects.toThrow();
  });
});

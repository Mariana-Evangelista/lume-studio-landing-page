import { afterEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { cleanupWorkspace } from "../../../../src/engine/lifecycles/cleanup-workspace";
import { createTempRepo, git, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];

afterEach(async () => {
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

async function seed(root: string): Promise<void> {
  await git(root, [
    "worktree",
    "add",
    "-b",
    "lp/demo/add-demo-landing/task-1",
    join(root, "worktrees", "demo"),
  ]);

  const files = [
    "data/mastra.db",
    "data/mastra.db-wal",
    "data/task-runs.db",
    "data/task-runs.db-shm",
    "data/keep.txt",
    "playwright-report/index.html",
    "test-results/.last-run.json",
    ".mastra/run.json",
    ".workflow/design-manifests/index.json",
    "dist/index.html",
    "openspec/changes/add-demo-landing/tasks.json",
    "src/pages/index.astro",
    "tests/keep.test.ts",
  ];

  for (const file of files) {
    const path = join(root, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, "fixture\n", "utf8");
  }
}

describe("cleanupWorkspace", () => {
  it("removes workflow leftovers and is safe to run twice", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    await seed(temp.root);

    const first = await cleanupWorkspace({
      repoRoot: temp.root,
      env: {},
      log: () => {},
    });

    expect(first.worktrees).toHaveLength(1);
    expect(first.branches).toContain("lp/demo/add-demo-landing/task-1");
    expect(first.paths).toContain("worktrees");
    expect(first.paths).toContain("dist");
    expect(first.paths).toContain(".workflow");
    expect(first.paths).toContain(join("openspec", "changes"));
    expect(first.paths).toContain(join("data", "mastra.db"));
    expect(first.paths).toContain(join("data", "task-runs.db"));

    expect(existsSync(join(temp.root, "worktrees"))).toBe(false);
    expect(existsSync(join(temp.root, "src", "pages", "index.astro"))).toBe(true);
    expect(existsSync(join(temp.root, "tests", "keep.test.ts"))).toBe(true);
    expect(existsSync(join(temp.root, "data", "keep.txt"))).toBe(true);
    expect(existsSync(join(temp.root, "data", "mastra.db"))).toBe(false);
    expect(existsSync(join(temp.root, "openspec", "changes"))).toBe(false);
    expect(existsSync(join(temp.root, ".workflow"))).toBe(false);

    const branches = await git(temp.root, ["branch", "--list"]);
    expect(branches).not.toContain("lp/demo/add-demo-landing/task-1");
    expect(branches).toContain("main");

    const second = await cleanupWorkspace({
      repoRoot: temp.root,
      env: {},
      log: () => {},
    });

    expect(second.worktrees).toEqual([]);
    expect(second.branches).toEqual([]);
    expect(second.paths).toEqual([]);
  });

  it("can keep the run databases", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    await seed(temp.root);

    await cleanupWorkspace({
      repoRoot: temp.root,
      env: {},
      keepDatabase: true,
      log: () => {},
    });

    expect(existsSync(join(temp.root, "data", "mastra.db"))).toBe(true);
    expect(existsSync(join(temp.root, "data", "task-runs.db"))).toBe(true);
    expect(existsSync(join(temp.root, "dist"))).toBe(false);
  });
});

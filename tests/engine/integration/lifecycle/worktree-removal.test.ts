import { afterEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GitHeadlessAdapter } from "../../../../src/engine/adapters/git-headless-adapter";
import type { PullRequestAdapter } from "../../../../src/engine/adapters/pr-adapter";
import {
  cleanupWorktree,
  retryPendingModuleCleanup,
} from "../../../../src/engine/lifecycles/cleanup-worktree";
import { TaskRunRepository } from "../../../../src/engine/persistence/task-run-repository";
import { verifyMergeLogic } from "../../../../src/mastra/workflows/steps/verify-merge-step";
import { createTempRepo, git, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];
const opened: TaskRunRepository[] = [];
const originalCleanupDir = process.env.WORKFLOW_CLEANUP_DIR;

afterEach(async () => {
  for (const repo of opened.splice(0)) {
    repo.close();
  }
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
  if (originalCleanupDir === undefined) {
    delete process.env.WORKFLOW_CLEANUP_DIR;
  } else {
    process.env.WORKFLOW_CLEANUP_DIR = originalCleanupDir;
  }
});

describe("worktree removal after merge", () => {
  it("continues when git metadata is gone and the directory cannot be removed by the adapter", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);

    const worktreePath = join(temp.root, "worktrees", "demo-task");
    process.env.WORKFLOW_CLEANUP_DIR = join(temp.root, "cleanup");
    await mkdir(join(worktreePath, "node_modules"), { recursive: true });
    await writeFile(join(worktreePath, "node_modules", "locked.node"), "locked\n", "utf8");

    const repo = new TaskRunRepository(join(temp.root, "data", "task-runs.db"));
    opened.push(repo);
    const now = new Date().toISOString();
    repo.create({
      runId: "run-2",
      projectId: "demo",
      changeId: "add-demo-landing",
      taskId: "task-2",
      taskTitle: "Demo task",
      taskDescription: "Demo task",
      sectionId: "hero",
      branch: "lp/demo/add-demo-landing/task-2",
      worktreePath,
      baseRef: "main",
      status: "merged",
      attempts: 1,
      createdAt: now,
      updatedAt: now,
    });

    const adapter = {
      create: async () => {
        throw new Error("not used");
      },
      remove: async () => {
        throw new Error("Invalid argument");
      },
      prune: async () => {},
    };

    await expect(
      cleanupWorktree("run-2", adapter, repo, {
        preserveLogs: false,
        artifactsDir: join(temp.root, "artifacts"),
      }),
    ).resolves.toBeUndefined();
    expect(existsSync(worktreePath)).toBe(false);
  });

  it("reuses an existing worktree on the same branch and preserves uncommitted work", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);

    const branch = "lp/demo/add-demo-landing/task-reuse";
    const worktreesRoot = join(temp.root, "worktrees");
    const adapter = new GitHeadlessAdapter(temp.root, worktreesRoot);
    const first = await adapter.create({
      repoId: "local",
      name: "demo-task-reuse",
      baseRef: "main",
      branch,
    });
    await writeFile(join(first.worktreePath, "sentinel.txt"), "keep\n", "utf8");

    const second = await adapter.create({
      repoId: "local",
      name: "demo-task-reuse",
      baseRef: "main",
      branch,
    });

    expect(second.worktreePath).toBe(first.worktreePath);
    expect(existsSync(join(second.worktreePath, "sentinel.txt"))).toBe(true);
  });

  it("removes the worktree, keeps the branch and preserves logs", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);

    const branch = "lp/demo/add-demo-landing/task-1";
    const worktreesRoot = join(temp.root, "worktrees");
    const adapter = new GitHeadlessAdapter(temp.root, worktreesRoot);
    const worktree = await adapter.create({
      repoId: "local",
      name: "demo-task-1",
      baseRef: "main",
      branch,
    });

    await mkdir(join(worktree.worktreePath, "playwright-report"), { recursive: true });
    await writeFile(
      join(worktree.worktreePath, "playwright-report", "index.html"),
      "report\n",
      "utf8",
    );
    await mkdir(join(worktree.worktreePath, ".workflow"), { recursive: true });
    await writeFile(
      join(worktree.worktreePath, ".workflow", "architecture-report.json"),
      JSON.stringify({ status: "clean", summary: "No findings.", findings: [] }),
      "utf8",
    );

    const repo = new TaskRunRepository(join(temp.root, "data", "task-runs.db"));
    opened.push(repo);

    const now = new Date().toISOString();
    repo.create({
      runId: "run-1",
      projectId: "demo",
      changeId: "add-demo-landing",
      taskId: "task-1",
      taskTitle: "Demo task",
      taskDescription: "Demo task",
      sectionId: "hero",
      branch,
      worktreePath: worktree.worktreePath,
      baseRef: "main",
      status: "approved",
      attempts: 1,
      createdAt: now,
      updatedAt: now,
    });

    const prAdapter: PullRequestAdapter = {
      create: async () => ({
        number: 7,
        url: "https://github.com/x/y/pull/7",
        state: "OPEN",
      }),
      getState: async () => ({
        number: 7,
        url: "https://github.com/x/y/pull/7",
        state: "MERGED",
      }),
    };

    const result = await verifyMergeLogic(
      {
        runId: "run-1",
        prNumber: 7,
        prUrl: "https://github.com/x/y/pull/7",
        changeId: "add-demo-landing",
        taskId: "task-1",
      },
      {
        prAdapter,
        repo,
        getMergeSha: async () => "merge-sha",
        cleanup: (runId) =>
          cleanupWorktree(runId, adapter, repo, {
            preserveLogs: true,
            artifactsDir: join(temp.root, "artifacts"),
          }),
      },
    );

    expect(result.status).toBe("merged");
    expect(existsSync(worktree.worktreePath)).toBe(false);
    expect(
      existsSync(join(temp.root, "artifacts", "run-1", "playwright-report", "index.html")),
    ).toBe(true);
    expect(
      existsSync(join(temp.root, "artifacts", "run-1", ".workflow", "architecture-report.json")),
    ).toBe(true);

    const branches = await git(temp.root, ["branch", "--list", branch]);
    expect(branches).toContain(branch);
    expect(repo.findById("run-1")?.status).toBe("merged");
  });

  it("retries quarantined node_modules and clears pending entries", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);

    const cleanupDir = join(temp.root, "cleanup");
    const target = join(cleanupDir, "run-3-quarantine");
    process.env.WORKFLOW_CLEANUP_DIR = cleanupDir;

    await mkdir(join(target, "package"), { recursive: true });
    await writeFile(join(target, "package", "file.txt"), "quarantined\n", "utf8");
    await writeFile(join(cleanupDir, "pending.json"), JSON.stringify([target]), "utf8");

    await retryPendingModuleCleanup();

    expect(existsSync(target)).toBe(false);
    expect(existsSync(join(cleanupDir, "pending.json"))).toBe(false);
  });
});

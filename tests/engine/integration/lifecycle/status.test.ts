import { afterEach, describe, expect, it } from "vitest";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { TaskRunRepository } from "../../../../src/engine/persistence/task-run-repository";
import {
  buildWorkflowStatus,
  formatWorkflowStatus,
} from "../../../../src/engine/status/workflow-status";
import { createTempRepo, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];
const opened: TaskRunRepository[] = [];

afterEach(async () => {
  for (const repo of opened.splice(0)) {
    repo.close();
  }
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

function tasksFile(statuses: Array<"done" | "in_progress" | "pending">) {
  return {
    changeId: "add-demo-landing",
    tasks: statuses.map((status, index) => ({
      id: `task-${index + 1}`,
      title: `Task ${index + 1}`,
      description: `Implement task ${index + 1}`,
      agent: "astro-builder",
      sectionId: "hero",
      files: { owned: ["src/components/hero/Hero.astro"], readOnly: [] },
      acceptance: ["Gates pass"],
      behaviors: [],
      skills: [],
      dependsOn: [],
      status,
    })),
  };
}

async function seedTasks(root: string, path: string): Promise<void> {
  const target = join(root, path);
  await mkdir(target, { recursive: true });
  await writeFile(
    join(target, "tasks.json"),
    `${JSON.stringify(tasksFile(["done", "in_progress", "pending"]), null, 2)}\n`,
    "utf8",
  );
}

function createRun(root: string): TaskRunRepository {
  const repo = new TaskRunRepository(join(root, "data", "task-runs.db"));
  opened.push(repo);

  const now = new Date().toISOString();
  repo.create({
    runId: "run-1",
    projectId: "demo",
    changeId: "add-demo-landing",
    taskId: "task-2",
    taskTitle: "Task 2",
    taskDescription: "Implement task 2",
    sectionId: "hero",
    branch: "lp/demo/add-demo-landing/task-2",
    worktreePath: join(root, "worktrees", "demo-task-2"),
    baseRef: "origin/main",
    status: "awaiting-review",
    attempts: 1,
    pullRequestNumber: 12,
    pullRequestUrl: "https://github.com/x/y/pull/12",
    lastError: "visual gate failed",
    createdAt: now,
    updatedAt: now,
  });

  return repo;
}

describe("workflow status", () => {
  it("reports the run, PR, task, last gate and next action", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    await seedTasks(temp.root, join("openspec", "changes", "add-demo-landing"));

    const repo = createRun(temp.root);
    const status = await buildWorkflowStatus({ repoRoot: temp.root, repo });
    const output = formatWorkflowStatus(status);

    expect(status.run?.runId).toBe("run-1");
    expect(status.tasks).toMatchObject({
      source: "active",
      done: 1,
      total: 3,
      nextTaskId: "task-2",
    });
    expect(status.lastGate).toBe("visual gate failed");
    expect(status.nextAction).toContain("PR #12");

    expect(output).toContain("Run: run-1");
    expect(output).toContain("Task: task-2 - Task 2");
    expect(output).toContain("PR: #12 https://github.com/x/y/pull/12");
    expect(output).toContain("Last gate: visual gate failed");
    expect(output).toContain("Tasks: 1/3 done (next task-2) [active]");
    expect(output).toContain("Next:");
  });

  it("reads task state from the archive after a change is archived", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    await seedTasks(
      temp.root,
      join("openspec", "changes", "archive", "2026-01-01-add-demo-landing"),
    );
    await rm(join(temp.root, "openspec", "changes", "add-demo-landing"), {
      recursive: true,
      force: true,
    });

    const repo = createRun(temp.root);
    const status = await buildWorkflowStatus({ repoRoot: temp.root, repo });

    expect(status.tasks).toMatchObject({
      source: "archive",
      done: 1,
      total: 3,
      nextTaskId: "task-2",
    });
    expect(formatWorkflowStatus(status)).toContain("[archive]");
  });

  it("handles an empty database", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    const repo = new TaskRunRepository(join(temp.root, "data", "task-runs.db"));
    opened.push(repo);

    const status = await buildWorkflowStatus({ repoRoot: temp.root, repo });

    expect(status.run).toBeNull();
    expect(formatWorkflowStatus(status)).toContain("Run: none");
  });
});

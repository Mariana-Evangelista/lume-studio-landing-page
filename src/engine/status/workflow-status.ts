import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { TasksFileSchema, type TasksFile } from "../schemas";
import type { TaskRun } from "../types/task-run";

export type TaskRunReader = {
  findById(runId: string): TaskRun | undefined;
  list(limit?: number): TaskRun[];
};

export type TaskProgress = {
  changeId: string;
  path: string;
  source: "active" | "archive";
  total: number;
  done: number;
  nextTaskId?: string;
};

export type WorkflowStatus = {
  run: TaskRun | null;
  tasks: TaskProgress | null;
  lastGate: string | null;
  nextAction: string;
};

export type BuildStatusOptions = {
  repoRoot?: string;
  runId?: string;
  repo: TaskRunReader;
};

async function readTasks(path: string): Promise<TasksFile | null> {
  try {
    const parsed = TasksFileSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function toProgress(
  changeId: string,
  path: string,
  source: TaskProgress["source"],
  tasks: TasksFile,
): TaskProgress {
  const done = tasks.tasks.filter((task) => task.status === "done").length;
  const next =
    tasks.tasks.find((task) => task.status === "in_progress") ??
    tasks.tasks.find((task) => task.status === "pending");
  return {
    changeId,
    path,
    source,
    total: tasks.tasks.length,
    done,
    nextTaskId: next?.id,
  };
}

async function findArchivedTasks(
  repoRoot: string,
  changeId: string,
): Promise<TaskProgress | null> {
  const archiveRoot = join(repoRoot, "openspec", "changes", "archive");

  try {
    const entries = await readdir(archiveRoot);
    const matches = entries
      .filter((entry) => entry === changeId || entry.endsWith(`-${changeId}`))
      .sort()
      .reverse();

    for (const entry of matches) {
      const path = join(archiveRoot, entry, "tasks.json");
      const tasks = await readTasks(path);
      if (tasks) {
        return toProgress(changeId, path, "archive", tasks);
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function readTaskProgress(
  repoRoot: string,
  changeId: string,
): Promise<TaskProgress | null> {
  const activePath = join(repoRoot, "openspec", "changes", changeId, "tasks.json");
  if (existsSync(activePath)) {
    const tasks = await readTasks(activePath);
    if (tasks) {
      return toProgress(changeId, activePath, "active", tasks);
    }
  }

  return findArchivedTasks(repoRoot, changeId);
}

function nextAction(run: TaskRun | null, tasks: TaskProgress | null): string {
  if (!run) {
    return "Run `npm run engine:run` to start a new task.";
  }

  const pr = run.pullRequestNumber ? `PR #${run.pullRequestNumber}` : "the PR";

  switch (run.status) {
    case "awaiting-review":
    case "approved":
      return `Review and merge ${pr}, then run \`npm run engine:list-runs\` and \`npm run engine:resume <mastraRunId>\`.`;
    case "changes-requested":
      return "Address the review comments, merge the PR, then resume the run.";
    case "merged":
      return "Resume the run to finish cleanup/archive, then run `npm run engine:run` for the next task.";
    case "completed":
      return tasks && tasks.done < tasks.total
        ? `Run \`npm run engine:run\` to start the next task (${tasks.nextTaskId ?? "next"}).`
        : "All tasks are complete.";
    case "failed":
      return "Fix the last failure, then resume the run or run `npm run engine:cleanup` and start a new run.";
    default:
      return "Resume with `npm run engine:resume <mastraRunId>`; find the id with `npm run engine:list-runs`.";
  }
}

export async function buildWorkflowStatus(
  options: BuildStatusOptions,
): Promise<WorkflowStatus> {
  const repoRoot = options.repoRoot ?? process.cwd();
  const run = options.runId
    ? options.repo.findById(options.runId) ?? null
    : options.repo.list(1)[0] ?? null;

  const tasks = run ? await readTaskProgress(repoRoot, run.changeId) : null;

  return {
    run,
    tasks,
    lastGate: run?.lastError ?? null,
    nextAction: nextAction(run, tasks),
  };
}

export function formatWorkflowStatus(status: WorkflowStatus): string {
  const { run, tasks, lastGate, nextAction: action } = status;

  if (!run) {
    return [
      "Workflow status",
      "Run: none",
      "Next: Run `npm run engine:run` to start a new task.",
    ].join("\n");
  }

  const lines = [
    "Workflow status",
    `Run: ${run.runId}`,
    `Project: ${run.projectId}`,
    `Change: ${run.changeId}`,
    `Task: ${run.taskId} - ${run.taskTitle}`,
    `Status: ${run.status}`,
    `Attempts: ${run.attempts}`,
    `Branch: ${run.branch}`,
    `Base ref: ${run.baseRef}`,
    `Worktree: ${run.worktreePath}`,
    `PR: ${run.pullRequestNumber ? `#${run.pullRequestNumber} ${run.pullRequestUrl ?? ""}`.trim() : "none"}`,
    `Last gate: ${lastGate ?? "none"}`,
  ];

  if (tasks) {
    lines.push(
      `Tasks: ${tasks.done}/${tasks.total} done (next ${tasks.nextTaskId ?? "none"}) [${tasks.source}]`,
    );
  } else {
    lines.push("Tasks: no tasks.json found (active or archive).");
  }

  lines.push(`Next: ${action}`);
  return lines.join("\n");
}

import "dotenv/config";
import { existsSync } from "node:fs";
import { mastra } from "../src/mastra";
import { TaskRunRepository } from "../src/engine/persistence/task-run-repository";
import type { TaskRun } from "../src/engine/types/task-run";

interface SuspendedRun {
  runId: string;
  workflowName: string;
  updatedAt: Date;
  steps: string[];
  domainRunId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSnapshot(raw: unknown): Record<string, unknown> | null {
  let value = raw;

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }

  return isRecord(value) ? value : null;
}

function readDomainRunId(snapshot: Record<string, unknown>): string | undefined {
  const context = snapshot.context;
  if (!isRecord(context)) return undefined;

  const input = context.input;
  if (!isRecord(input)) return undefined;

  return typeof input.runId === "string" && input.runId.length > 0 ? input.runId : undefined;
}

function readSuspendedSteps(snapshot: Record<string, unknown>): string[] {
  const paths = snapshot.suspendedPaths;
  if (!isRecord(paths)) return [];

  return Object.entries(paths)
    .filter(([, indexes]) => Array.isArray(indexes) && indexes.length > 0)
    .map(([step]) => step);
}

async function collectSuspendedRuns(): Promise<SuspendedRun[]> {
  const workflow = mastra.getWorkflow("websites-workflow");
  const { runs } = await workflow.listWorkflowRuns({ perPage: false });

  const suspended: SuspendedRun[] = [];

  for (const run of runs) {
    const snapshot = readSnapshot(run.snapshot);

    if (!snapshot) {
      console.warn(`⚠️ Failed to decode the snapshot for run ${run.runId}`);
      continue;
    }

    if (snapshot.status !== "suspended") continue;

    suspended.push({
      runId: run.runId,
      workflowName: run.workflowName,
      updatedAt: new Date(run.updatedAt),
      steps: readSuspendedSteps(snapshot),
      domainRunId: readDomainRunId(snapshot),
    });
  }

  return suspended.sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
}

function formatTaskRun(task: TaskRun): string[] {
  const pullRequest = task.pullRequestNumber
    ? `#${task.pullRequestNumber} ${task.pullRequestUrl ?? ""}`.trim()
    : "none";

  return [
    `  Task: ${task.taskId} - ${task.taskTitle}`,
    `  Change: ${task.changeId}`,
    `  PR: ${pullRequest}`,
    `  Task run status: ${task.status}`,
  ];
}

function formatMissingTaskRun(domainRunId?: string): string[] {
  return domainRunId
    ? [`  Task run: ${domainRunId} (no row in data/task-runs.db)`]
    : ["  Task run: unknown"];
}

function formatRun(run: SuspendedRun, task?: TaskRun): string {
  return [
    `- Run ID: ${run.runId}`,
    `  Workflow: ${run.workflowName}`,
    "  Status: suspended",
    `  Suspended at: ${run.steps.join(", ") || "unknown"}`,
    `  Updated: ${run.updatedAt.toLocaleString()}`,
    ...(task ? formatTaskRun(task) : formatMissingTaskRun(run.domainRunId)),
    "",
    "  💡 To resume, run:",
    `  npm run engine:resume ${run.runId}`,
  ].join("\n");
}

async function main(): Promise<void> {
  const suspendedRuns = await collectSuspendedRuns();

  if (suspendedRuns.length === 0) {
    console.warn("No suspended runs were found.");
    return;
  }

  const dbPath = process.env.TASK_RUN_DB_PATH ?? "data/task-runs.db";
  const repository = existsSync(dbPath) ? new TaskRunRepository(dbPath) : null;

  try {
    console.warn("🛑 Suspended runs found:\n");

    for (const run of suspendedRuns) {
      const task = run.domainRunId ? repository?.findById(run.domainRunId) : undefined;
      console.warn(formatRun(run, task));
      console.warn("");
    }
  } finally {
    repository?.close();
  }
}

void main().catch((error) => {
  console.error(`❌ Failed to list workflow runs: ${(error as Error).message}`);
  process.exitCode = 1;
});

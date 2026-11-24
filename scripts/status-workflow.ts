import "dotenv/config";
import { existsSync } from "node:fs";
import { TaskRunRepository } from "../src/engine/persistence/task-run-repository";
import { buildWorkflowStatus, formatWorkflowStatus } from "../src/engine/status/workflow-status";

async function main(): Promise<void> {
  const requestedRunId = process.argv.slice(2).find((arg) => !arg.startsWith("-"));
  const dbPath = process.env.TASK_RUN_DB_PATH ?? "data/task-runs.db";

  if (!existsSync(dbPath)) {
    console.warn("Workflow status");
    console.warn("Run: none");
    console.warn(`No task-run database at ${dbPath}.`);
    console.warn("Next: Run `npm run engine:run` to start a new task.");
    return;
  }

  const repo = new TaskRunRepository(dbPath);

  try {
    const status = await buildWorkflowStatus({
      repoRoot: process.cwd(),
      runId: requestedRunId,
      repo,
    });
    console.warn(formatWorkflowStatus(status));
  } finally {
    repo.close();
  }
}

void main();

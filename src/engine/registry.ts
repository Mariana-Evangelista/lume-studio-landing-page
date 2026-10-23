import { TaskRunRepository } from "./persistence/task-run-repository";
import { GitHubPrAdapter } from "./adapters/github-pr-adapter";
import type { PullRequestAdapter } from "./adapters/pr-adapter";

let taskRunRepositoryInstance: TaskRunRepository | null = null;
let prAdapterInstance: PullRequestAdapter | null = null;

export function getTaskRunRepository(): TaskRunRepository {
  if (!taskRunRepositoryInstance) {
    taskRunRepositoryInstance = new TaskRunRepository(
      process.env.TASK_RUN_DB_PATH ?? "data/task-runs.db",
    );
  }
  return taskRunRepositoryInstance;
}

export function getPrAdapter(): PullRequestAdapter {
  if (!prAdapterInstance) {
    prAdapterInstance = new GitHubPrAdapter();
  }
  return prAdapterInstance;
}


export function resetRegistry(): void {
  taskRunRepositoryInstance = null;
  prAdapterInstance = null;
}
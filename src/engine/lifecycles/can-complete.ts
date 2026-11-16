import type { TaskRun } from "../types/task-run";


export function canComplete(run: TaskRun): boolean {
  return run.status === "merged" && Boolean(run.commitSha || run.pullRequestNumber);
}
import type { FailureSource } from "../failures/failure";
import type { GateError } from "../schemas/gate-error";

export type TaskStatus =
  | "validated"
  | "planned"
  | "worktree-created"
  | "implementing"
  | "validating"
  | "pr-open"
  | "awaiting-review"
  | "changes-requested"
  | "approved"
  | "merged"
  | "completed"
  | "failed";

export type TaskRun = {
  runId: string;
  projectId: string;
  changeId: string;
  taskId: string;
  taskTitle: string;
  taskDescription: string;
  sectionId: string;
  branch: string;
  worktreePath: string;
  baseRef: string;
  commitSha?: string;
  pullRequestNumber?: number;
  pullRequestUrl?: string;
  status: TaskStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
  failureSource?: FailureSource;
  failureHistory?: GateError[];
};

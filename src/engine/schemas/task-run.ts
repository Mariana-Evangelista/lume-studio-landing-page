import { z } from "zod";
import { FailureSourceSchema } from "../failures/failure";
import { GateErrorSchema } from "./gate-error";

export const TaskStatusSchema = z.enum([
  "validated",
  "planned",
  "worktree-created",
  "implementing",
  "validating",
  "pr-open",
  "awaiting-review",
  "changes-requested",
  "approved",
  "merged",
  "completed",
  "failed",
]);

export const TaskRunSchema = z.object({
  runId: z.string().min(1),
  projectId: z.string().min(1),
  changeId: z.string().min(1),
  taskId: z.string().min(1),
  branch: z.string().min(1),
  worktreePath: z.string().min(1),
  baseRef: z.string().min(1),
  commitSha: z.string().optional(),
  pullRequestNumber: z.number().int().positive().optional(),
  pullRequestUrl: z.url().optional(),
  status: TaskStatusSchema,
  attempts: z.number().int().nonnegative().default(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  lastError: z.string().optional(),
  failureSource: FailureSourceSchema.optional(),
  failureHistory: z.array(GateErrorSchema).optional(),
});

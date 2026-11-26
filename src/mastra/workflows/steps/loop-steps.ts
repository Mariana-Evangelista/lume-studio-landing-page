import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { FailureSourceSchema } from "../../../engine/failures/failure";
import { GateErrorSchema } from "../../../engine/schemas";
import { normalizeBranchName } from "../../../engine/git/base-ref";

export const initLoopStep = createStep({
  id: "init-loop",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    attempts: z.number(),
    gateError: z.string().optional(),
    gateErrors: z.array(GateErrorSchema),
    failureSource: FailureSourceSchema.optional(),
  }),
  execute: async ({ inputData }) => ({
    ...inputData,
    attempts: 0,
    gateError: undefined,
    gateErrors: [],
    failureSource: undefined,
  }),
});

export const FinalGateSchema = z.object({
  runId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseBranch: z.string(),
  pageId: z.string().optional(),
  sectionId: z.string(),
  title: z.string(),
  body: z.string(),
  pageSpec: z.any(),
  gateError: z.string().optional(),
  gateErrors: z.array(GateErrorSchema).default([]),
  failureSource: FailureSourceSchema.optional(),
  changeId: z.string(),
  taskId: z.string(),
  // Default keeps runs suspended by older builds resumable.
  attempts: z.number().default(0),
  commitSha: z.string().optional(),
});

export const FinalCheckInputSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
  changeId: z.string(),
  taskId: z.string(),
  taskTitle: z.string().default(""),
  taskDescription: z.string().default(""),
  pageId: z.string().optional(),
  sectionId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseRef: z.string(),
  // Default keeps runs suspended by older builds resumable.
  attempts: z.number().default(0),
  gateError: z.string().optional(),
  gateErrors: z.array(GateErrorSchema).default([]),
  failureSource: FailureSourceSchema.optional(),
  commitSha: z.string().optional(),
});

export const finalCheckStep = createStep({
  id: "final-check",
  inputSchema: FinalCheckInputSchema,
  outputSchema: FinalGateSchema,
  execute: async ({ inputData }) => {
    const title = `feat(${inputData.projectId}): ${inputData.taskId}`;
    const body = `Change: ${inputData.changeId}\nTask: ${inputData.taskId}`;

    if (inputData.gateError) {
      console.warn(
        inputData.failureSource === "engine"
          ? "🛠️ [final-check] Engine failure detected. This run needs a template or environment fix, not another code attempt."
          : "🚨 [final-check] Gates failed after the last attempt. The PR will be flagged and the run marked as failed.",
      );
    }

    return {
      runId: inputData.runId,
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: normalizeBranchName(inputData.baseRef),
      title,
      body,
      pageSpec: inputData.pageSpec,
      gateError: inputData.gateError,
      gateErrors: inputData.gateErrors,
      failureSource: inputData.failureSource,
      pageId: inputData.pageId,
      sectionId: inputData.sectionId,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      attempts: inputData.attempts,
      commitSha: inputData.commitSha,
    };
  },
});

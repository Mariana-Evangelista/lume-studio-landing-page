import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { visualTreeSchema } from "../../agents/visual-analyzer";

export const initLoopStep = createStep({
  id: "init-loop",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema,
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema,
    attempts: z.number(),
    gateError: z.string().optional(),
  }),
  execute: async ({ inputData }) => ({
    ...inputData,
    attempts: 0,
    gateError: undefined,
  }),
});

export const FinalGateSchema = z.object({
  runId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseBranch: z.string(),
  title: z.string(),
  body: z.string(),
  pageSpec: z.any(),
});



export const finalCheckStep = createStep({
  id: "final-check",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema,
    attempts: z.number(),
    gateError: z.string().optional(),
    commitSha: z.string().optional(),
  }),
  outputSchema: FinalGateSchema,
  execute: async ({ inputData }) => {
    if (inputData.gateError) {
      throw new Error(
        `The task failed after ${inputData.attempts} attempts. Last error:\n${inputData.gateError}`
      );
    }

    return {
      runId: inputData.runId,
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: inputData.baseRef.replace(/^origin\//, ""),
      title: `feat(${inputData.projectId}): ${inputData.taskId}`,
      body: `Change: ${inputData.changeId}\nTask: ${inputData.taskId}`,
      pageSpec: inputData.pageSpec,
    };
  },
});
import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import { createWorktreeStep } from "./steps/create-worktree-step";
import { analyzeVisualStep } from "./steps/analyze-visual-step";
import { implementAndGateStep } from "./steps/implement-and-gate-step";
import { initLoopStep, finalCheckStep } from "./steps/loop-steps";
import { runBehaviorGateStep } from "./steps/run-behavior-gate-step";
import { runVisualGateStep } from "./steps/run-visual-gate-step";
import { openPrStep } from "./steps/open-pr-step";
import { verifyMergeStep } from "./steps/verify-merge-step";
import { archiveStep } from "./steps/archive-step";

const addBranchStep = createStep({
  id: "add-branch",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    sectionId: z.string()
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    sectionId: z.string(),
    branch: z.string(),
    baseRef: z.string(),
  }),
  execute: async ({ inputData }) => ({
    ...inputData,
    branch: `lp/${inputData.projectId}/${inputData.changeId}/${inputData.taskId}`,
    baseRef: "master",
  }),
});

export const taskWorkflow = createWorkflow({
  id: "task-workflow",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    sectionId: z.string()
  }),
  outputSchema: z.object({
    runId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    sectionId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
})
  .then(addBranchStep)
  .then(createWorktreeStep)
  .then(analyzeVisualStep)
  .then(initLoopStep)
  .dowhile(
    implementAndGateStep,
    async ({ inputData }) => !!inputData.gateError && inputData.attempts < 3
  )
  .then(finalCheckStep)
  .then(runBehaviorGateStep)
  .then(runVisualGateStep)
  .then(openPrStep)      
  .then(verifyMergeStep)
  .then(archiveStep)
  .commit();
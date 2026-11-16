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
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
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
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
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
  pageId: z.string().optional(),
  sectionId: z.string(),
  title: z.string(),
  body: z.string(),
  pageSpec: z.any(),
  gateError: z.string().optional(),
  changeId: z.string(),
  taskId: z.string(),
});

export const finalCheckStep = createStep({
  id: "final-check",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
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
    let title = `feat(${inputData.projectId}): ${inputData.taskId}`;
    let body = `Change: ${inputData.changeId}\nTask: ${inputData.taskId}`;

    if (inputData.gateError) {
    console.warn("🚨 [final-check] Gates failed. The worktree will be kept, and a fix PR will be opened.");

    title = `⚠️ [GATES FAILED] ${title}`;
    body += `\n\n### 🚨 Errors detected in Quality Gates:\n\`\`\`\n${inputData.gateError}\n\`\`\`\n\n*The code has been committed to the worktree. Please review the errors above and perform a merge or a manual commit.*`;
    }

    return {
      runId: inputData.runId,
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: inputData.baseRef.replace(/^origin\//, ""),
      title: title,
      body: body,
      pageSpec: inputData.pageSpec,
      gateError: inputData.gateError,
      pageId: inputData.pageId,
      sectionId: inputData.sectionId,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
    };
  },
});
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";

export const runGatesStep = createStep({
  id: "run-gates",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    commitSha: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseBranch: z.string(),
    title: z.string(),
    body: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    commitSha: z.string(),
  }),
  execute: async ({ inputData }) => {
    const pageSpec = inputData.pageSpec as { project?: { name?: string } };
    const projectName = pageSpec?.project?.name ?? inputData.projectId;

    return {
      runId: inputData.runId,
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: inputData.baseRef.replace(/^origin\//, ""),
      title: `feat(${inputData.projectId}): ${inputData.taskId} - ${projectName}`,
      body: `Task ${inputData.taskId} da change ${inputData.changeId}.`,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      commitSha: inputData.commitSha,
    };
  },
});
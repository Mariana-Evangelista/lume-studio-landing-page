import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { buildBranchName } from "../../../engine/git/branch-naming";
import { getTaskRunRepository } from "../../../engine/registry";

export const createWorktreeStep = createStep({
  id: "create-worktree",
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
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    sectionId: z.string()
  }),
  retries: 0,
  execute: async ({ inputData }) => {
    const { adapter } = await createWorktreeAdapter();
    const branch = buildBranchName(
      inputData.projectId,
      inputData.changeId,
      inputData.taskId,
    );
    const worktree = await adapter.create({
      repoId: process.env.ORCA_REPO_ID ?? "local",
      name: `${inputData.changeId}-${inputData.taskId}`,
      baseRef: "master",
      branch,
    });

    const repo = getTaskRunRepository();
    const now = new Date().toISOString();

    repo.create({
      runId: inputData.runId,
      projectId: inputData.projectId,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      taskTitle: inputData.taskTitle,             
      taskDescription: inputData.taskDescription, 
      sectionId: inputData.sectionId,    
      branch: worktree.branch,
      worktreePath: worktree.worktreePath,
      baseRef: worktree.baseRef,
      status: "worktree-created",
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    console.warn(`💾 [create-worktree] TaskRun ${inputData.runId} saved in the bank.`);
    console.warn(`TaskId: ${inputData.taskId}`)

    return {
      runId: inputData.runId,
      pageSpec: inputData.pageSpec,
      projectId: inputData.projectId,
      worktreePath: worktree.worktreePath,
      branch: worktree.branch,
      baseRef: worktree.baseRef,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      taskTitle: inputData.taskTitle,
      taskDescription: inputData.taskDescription,
      sectionId: inputData.sectionId
    };
  },
});
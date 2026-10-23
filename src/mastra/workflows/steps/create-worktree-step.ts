import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { buildBranchName } from "../../../engine/git/branch-naming";

export const createWorktreeStep = createStep({
  id: "create-worktree",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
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
  }),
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
    return {
      runId: inputData.runId,
      pageSpec: inputData.pageSpec,
      projectId: inputData.projectId,
      worktreePath: worktree.worktreePath,
      branch: worktree.branch,
      baseRef: worktree.baseRef,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
    };
  },
});
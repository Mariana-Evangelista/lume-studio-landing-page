import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { buildBranchName } from "../../../engine/git/branch-naming";
import { getTaskRunRepository } from "../../../engine/registry";

const execFileAsync = promisify(execFile);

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
    pageId: z.string().optional(),
    sectionId: z.string(),
    remainingTasks: z.number(),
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
    remainingTasks: z.number(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
  }),
  execute: async ({ inputData }) => {
    const repoRoot = process.cwd();

    console.warn(`🔄 [create-worktree] Fetching origin...`);
    try {
      await execFileAsync("git", ["fetch", "origin"], { cwd: repoRoot, shell: true });
    } catch (err) {
      console.warn(`⚠️ [create-worktree] Failed to fetch origin: ${(err as Error).message}`);
    }

    const baseRef = await (async () => {
    if (process.env.BASE_REF) {
      return process.env.BASE_REF;
    }

    try {
      const { stdout } = await execFileAsync(
        "git",
        ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"],
        { cwd: repoRoot },
      );
      return stdout.trim() || "origin/master";
    } catch {
      return "origin/master";
    }
  })();
    const branch = buildBranchName(inputData.projectId, inputData.changeId, inputData.taskId);

    console.warn(`🌿 [create-worktree] Creating branch ${branch} from ${baseRef}...`);

    const { adapter } = await createWorktreeAdapter();
    const worktree = await adapter.create({
      repoId: process.env.ORCA_REPO_ID ?? "local",
      name: `${inputData.changeId}-${inputData.taskId}`,
      baseRef,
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

    console.warn(`💾 [create-worktree] TaskRun ${inputData.runId} saved.`);

    return {
      runId: inputData.runId,
      pageSpec: inputData.pageSpec,
      projectId: inputData.projectId,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      taskTitle: inputData.taskTitle,
      taskDescription: inputData.taskDescription,
      pageId: inputData.pageId,
      sectionId: inputData.sectionId,
      remainingTasks: inputData.remainingTasks,
      worktreePath: worktree.worktreePath,
      branch: worktree.branch,
      baseRef: worktree.baseRef,
    };
  },
});
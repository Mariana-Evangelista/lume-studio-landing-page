import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { visualTreeSchema } from "../../agents/visual-analyzer";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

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
    console.warn("🚨 [final-check] Self-healing failed. Starting automatic cleanup...");

    try {
      await execFileAsync(
        "git",
        ["worktree", "remove", "--force", inputData.worktreePath],
        {
          cwd: process.cwd(),
        }
      );

      console.warn(`  ✅ Worktree removed: ${inputData.worktreePath}`);
    } catch (err) {
      console.warn(
        `  ⚠️ Failed to remove worktree: ${(err as Error).message}`
      );
    }

    try {
      await execFileAsync(
        "git",
        ["branch", "-D", inputData.branch],
        {
          cwd: process.cwd(),
        }
      );

      console.warn(`  ✅ Branch removed: ${inputData.branch}`);
    } catch (err) {
      console.warn(
        `  ⚠️ Failed to remove branch: ${(err as Error).message}`
      );
    }

    await execFileAsync("git", ["worktree", "prune"], {
      cwd: process.cwd(),
    }).catch(() => {});

    throw new Error(
      `Task failed after ${inputData.attempts} attempts. Last error:\n${inputData.gateError}`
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
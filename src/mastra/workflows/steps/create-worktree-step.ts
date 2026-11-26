import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { EngineFailureError } from "../../../engine/failures/failure";
import { resolveBaseRef } from "../../../engine/git/base-ref";
import { buildBranchName } from "../../../engine/git/branch-naming";
import { getTaskRunRepository } from "../../../engine/registry";
import type { GateError } from "../../../engine/schemas";
import { bootstrapWorktreeDependencies } from "../../../engine/worktree/dependencies";
import { writeGateError } from "../tasks";
import { toGateError } from "./gate-utils";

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

    const baseRef = await resolveBaseRef({ repoRoot });
    const branch = buildBranchName(inputData.projectId, inputData.changeId, inputData.taskId);

    console.warn(
      `🌿 [create-worktree] Creating branch ${branch} from ${baseRef.ref} (${baseRef.source})...`,
    );

    const { adapter } = await createWorktreeAdapter();
    const worktree = await adapter.create({
      repoId: process.env.ORCA_REPO_ID ?? "local",
      name: `${inputData.changeId}-${inputData.taskId}`,
      baseRef: baseRef.ref,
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

    console.warn(`📦 [create-worktree] Installing worktree dependencies...`);
    try {
      const dependencyCommand = await bootstrapWorktreeDependencies(worktree.worktreePath);
      console.warn(
        `✅ [create-worktree] Dependencies installed with ${dependencyCommand.command} ${dependencyCommand.args.join(" ")}.`,
      );
    } catch (error) {
      const failure =
        error instanceof EngineFailureError
          ? error
          : new EngineFailureError({
              gate: "dependencies",
              summary: `Worktree dependency bootstrap failed.\n${(error as Error).message}`,
              cause: error,
            });
      const gateError: GateError = toGateError({
        gate: failure.gate,
        command: failure.command,
        error: failure,
        source: "engine",
      });
      let history: GateError[] = [gateError];
      try {
        history = await writeGateError(worktree.worktreePath, gateError);
      } catch (writeError) {
        console.warn(
          `⚠️ [create-worktree] Could not write the dependency gate report: ${(writeError as Error).message}`,
        );
      }
      repo.updateStatus(inputData.runId, "failed", {
        failureSource: "engine",
        failureHistory: history,
        lastError: failure.message,
      });
      throw failure;
    }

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

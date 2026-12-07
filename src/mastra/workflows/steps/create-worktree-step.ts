import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { createWorktreeAdapter } from "../../../engine/adapters/worktree-factory";
import { EngineFailureError } from "../../../engine/failures/failure";
import { resolveBaseRef } from "../../../engine/git/base-ref";
import { isCommitRef } from "../../../engine/git/publish-base-branch";
import { publishWorktreeBranch } from "../../../engine/git/publish-worktree-branch";
import { resolveTaskBranchStart } from "../../../engine/git/task-branch-start";
import { buildBranchName } from "../../../engine/git/branch-naming";
import { getTaskRunRepository } from "../../../engine/registry";
import type { GateError } from "../../../engine/schemas";
import { bootstrapWorktreeDependencies } from "../../../engine/worktree/dependencies";
import { syncRepositoryDependencies } from "../../../engine/worktree/dependency-sync";
import { copyLatestAuditReports } from "../../../engine/worktree/audit-reports";
import { pageSectionIds, syncPrototypeAssets } from "../../../../scripts/design/sync-assets";
import { readTasksFile, writeGateError } from "../tasks";
import { toGateError } from "./gate-utils";
import { taskOwnsDependencyFiles } from "./task-dependency-ownership";

const execFileAsync = promisify(execFile);

async function resolveTaskDependencyOwnership(
  repoRoot: string,
  changeId: string,
  taskId: string,
): Promise<boolean> {
  try {
    const tasks = await readTasksFile(join(repoRoot, "openspec", "changes", changeId));
    return taskOwnsDependencyFiles(tasks, taskId);
  } catch (error: unknown) {
    console.warn(
      `⚠️ [create-worktree] Could not read the task plan for dependency ownership: ${(error as Error).message}`,
    );
    return false;
  }
}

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
      await execFileAsync("git", ["fetch", "origin"], { cwd: repoRoot });
    } catch (err) {
      console.warn(`⚠️ [create-worktree] Failed to fetch origin: ${(err as Error).message}`);
    }

    const baseRef = await resolveBaseRef({ repoRoot });
    const branch = buildBranchName(inputData.projectId, inputData.changeId, inputData.taskId);
    const start = await resolveTaskBranchStart({
      repoRoot,
      branch,
      baseRef: baseRef.ref,
      isCommitBase: isCommitRef(baseRef.ref, baseRef.source),
    });

    if (start.reused) {
      console.warn(
        `↩️ [create-worktree] Reusing unpublished remote branch ${branch} (${start.ahead} commit(s) ahead of ${baseRef.ref}).`,
      );
    }

    console.warn(
      `🌿 [create-worktree] Creating branch ${branch} from ${start.ref} (${baseRef.source})...`,
    );

    const { adapter } = await createWorktreeAdapter();
    const worktree = await adapter.create({
      repoId: process.env.ORCA_REPO_ID ?? "local",
      name: `${inputData.changeId}-${inputData.taskId}`,
      baseRef: start.ref,
      branch,
    });
    const designManifests = join(repoRoot, ".workflow", "design-manifests");
    if (existsSync(designManifests)) {
      const manifestTarget = join(worktree.worktreePath, ".workflow", "design-manifests");
      await mkdir(join(worktree.worktreePath, ".workflow"), { recursive: true });
      await cp(designManifests, manifestTarget, { recursive: true, force: true });
    }

    const prototypeAssets = join(repoRoot, "prototype", "assets");
    if (existsSync(prototypeAssets)) {
      const assets = await syncPrototypeAssets({
        root: worktree.worktreePath,
        prototypeRoot: prototypeAssets,
        sectionIds: pageSectionIds(inputData.pageSpec),
        sanity: Boolean(
          (inputData.pageSpec as { integrations?: { sanity?: unknown } } | null)?.integrations
            ?.sanity,
        ),
        media:
          (inputData.pageSpec as {
            media?: ReadonlyArray<{
              source: string;
              prototype?: string;
              editable?: boolean;
              sectionId: string;
            }>;
          } | null)?.media ?? [],
      });
      if (assets.copied.length > 0) {
        console.warn(
          `🖼️  [create-worktree] Synced ${assets.copied.length} prototype asset(s) into src/assets.`,
        );
      }
      for (const warning of assets.warnings) console.warn(`⚠️  [create-worktree] ${warning}`);
    }

    const published = await publishWorktreeBranch({
      worktreePath: worktree.worktreePath,
      branch: worktree.branch,
    });
    if (published.pushed) {
      console.warn(`📤 [create-worktree] Published branch ${worktree.branch} to origin.`);
    } else if (published.reason !== "up-to-date") {
      console.warn(
        `⚠️ [create-worktree] Could not publish branch ${worktree.branch}: ${published.detail ?? published.reason}. Push it manually with: git push -u origin HEAD:${worktree.branch}`,
      );
    }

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
      baseRef: baseRef.ref,
      status: "worktree-created",
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    if (inputData.taskId.endsWith("-remediation")) {
      const reports = await copyLatestAuditReports({
        repo,
        changeId: inputData.changeId,
        targetWorktree: worktree.worktreePath,
      });
      if (reports.copied.length > 0) {
        console.warn(`📝 [create-worktree] Copied audit reports: ${reports.copied.join(", ")}.`);
      }
      if (reports.missing.length > 0) {
        console.warn(
          `⚠️ [create-worktree] Audit reports not found: ${reports.missing.join(", ")}.`,
        );
      }
    }

    console.warn(`📦 [create-worktree] Preparing worktree dependencies...`);
    try {
      const taskOwnsDependencies = await resolveTaskDependencyOwnership(
        repoRoot,
        inputData.changeId,
        inputData.taskId,
      );
      await syncRepositoryDependencies({ repoRoot });
      const dependencyCommand = await bootstrapWorktreeDependencies(
        worktree.worktreePath,
        undefined,
        {
          repoRoot,
          skipLink: taskOwnsDependencies,
        },
      );
      console.warn(
        dependencyCommand.linked
          ? `🔗 [create-worktree] Reusing repository node_modules from ${dependencyCommand.args[0]}.`
          : `✅ [create-worktree] Dependencies installed with ${dependencyCommand.command} ${dependencyCommand.args.join(" ")}.`,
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
      baseRef: baseRef.ref,
    };
  },
});

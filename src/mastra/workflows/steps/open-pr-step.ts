import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";

const execFileAsync = promisify(execFile);

interface GhPrListResult {
  number: number;
  url: string;
  state: string;
}

export const openPrStep = createStep({
  id: "open-pr",
  inputSchema: z.object({
    runId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseBranch: z.string(),
    title: z.string(),
    body: z.string(),
    pageSpec: z.any(),
    gateError: z.string().optional(),
    pageId: z.string().optional(),
    sectionId: z.string().optional(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    prNumber: z.number(),
    prUrl: z.string(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  resumeSchema: z.object({
    decision: z.enum(["approve", "request_changes", "reject"]),
    comment: z.string().optional(),
  }),
  execute: async ({ inputData, resumeData, suspend }) => {
    const prAdapter = getPrAdapter();
    const repo = getTaskRunRepository();

    if (resumeData) {
      const taskRun = repo.findById(inputData.runId);
      if (!taskRun?.pullRequestNumber || !taskRun?.pullRequestUrl) {
        throw new Error(
          `Resume called but no PR data found for run ${inputData.runId}.`
        );
      }

      if (resumeData.decision === "reject") {
        repo.updateStatus(inputData.runId, "failed", {
          lastError: "PR rejected by reviewer",
        });
        throw new Error(`PR rejected: ${resumeData.comment ?? "no comment provided"}`);
      }

      if (resumeData.decision === "request_changes") {
        repo.updateStatus(inputData.runId, "changes-requested", {
          lastError: resumeData.comment,
        });
        throw new Error("changes-requested");
      }

      repo.updateStatus(inputData.runId, "approved");
      return {
        runId: inputData.runId,
        prNumber: taskRun.pullRequestNumber,
        prUrl: taskRun.pullRequestUrl,
        changeId: inputData.changeId,
        taskId: inputData.taskId,
      };
    }

    console.warn(`🚀 [open-pr] Pushing branch ${inputData.branch}...`);
    try {
      await execFileAsync("git", ["push", "-u", "origin", inputData.branch], {
        cwd: inputData.worktreePath,
        shell: true,
      });
    } catch {
      console.warn(`⚠️ [open-pr] Push failed or branch is already up to date.`);
    }

    let existingPr: GhPrListResult | null = null;
    try {
      const { stdout } = await execFileAsync(
        "gh",
        [
          "pr", "list",
          "--head", inputData.branch,
          "--state", "all",
          "--json", "number,url,state",
        ],
        { cwd: inputData.worktreePath, shell: true }
      );
      const list = JSON.parse(stdout) as GhPrListResult[];
      if (list.length > 0) {
        existingPr = list[0];
      }
    } catch (err) {
      console.warn(
        `⚠️ [open-pr] Could not check for existing PR: ${(err as Error).message}`
      );
    }

    let prNumber: number;
    let prUrl: string;

    if (existingPr) {
      console.warn(
        `ℹ️ [open-pr] PR already exists (#${existingPr.number}). Reusing.`
      );
      prNumber = existingPr.number;
      prUrl = existingPr.url;
    } else {
      try {
        const { stdout: log } = await execFileAsync(
          "git",
          ["log", `origin/${inputData.baseBranch}..HEAD`, "--oneline"],
          { cwd: inputData.worktreePath, shell: true }
        );
        if (!log.trim()) {
          throw new Error(
            `Branch "${inputData.branch}" has no commits ahead of "${inputData.baseBranch}". Cannot create empty PR.`
          );
        }
      } catch (err) {
        if ((err as Error).message.includes("Cannot create empty PR")) {
          throw err;
        }
      }

      console.warn(`📦 [open-pr] Creating Pull Request...`);
      const pr = await prAdapter.create({
        worktreePath: inputData.worktreePath,
        branch: inputData.branch,
        baseBranch: inputData.baseBranch,
        title: inputData.title,
        body: inputData.body,
      });
      prNumber = pr.number;
      prUrl = pr.url;
    }

    repo.updateStatus(inputData.runId, "awaiting-review", {
      pullRequestNumber: prNumber,
      pullRequestUrl: prUrl,
    });

    return await suspend({
      reason: "awaiting-review",
      prNumber,
      prUrl,
      instructions:
        "Review the PR and resume with decision: approve | request_changes | reject.",
    });
  },
});
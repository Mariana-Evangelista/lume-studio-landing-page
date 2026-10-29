import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";

const execFileAsync = promisify(execFile);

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
  }),
  outputSchema: z.object({
    runId: z.string(),
    prNumber: z.number(),
    prUrl: z.string(),
  }),
  resumeSchema: z.object({
    decision: z.enum(["approve", "request_changes", "reject"]),
    comment: z.string().optional(),
  }),
  execute: async ({ inputData, resumeData, suspend }) => {
    const prAdapter = getPrAdapter();
    const repo = getTaskRunRepository();

    console.warn(`🚀 [open-pr] Pushing branch ${inputData.branch}...`);
    try {
      await execFileAsync("git", ["push", "-u", "origin", inputData.branch], {
        cwd: inputData.worktreePath,
        shell: true,
      });
    } catch {
      console.warn(`⚠️ [open-pr] Push failed or branch is already up to date.`);
    }

    const pr = await prAdapter.create({
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: inputData.baseBranch,
      title: inputData.title,
      body: inputData.body,
    });

    repo.updateStatus(inputData.runId, "awaiting-review", {
      pullRequestNumber: pr.number,
      pullRequestUrl: pr.url,
    });

    if (!resumeData) {
      return await suspend({
        reason: "awaiting-review",
        prNumber: pr.number,
        prUrl: pr.url,
        instructions:
          "Review the PR and resume with decision: approve | request_changes | reject.",
      });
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
      prNumber: pr.number,
      prUrl: pr.url,
    };
  },
});
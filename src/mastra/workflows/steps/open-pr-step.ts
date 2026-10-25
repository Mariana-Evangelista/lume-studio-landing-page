import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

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

    console.warn(`🚀 [open-pr] Pushing branch ${inputData.branch} to origin...`);

    try {
      await execFileAsync("git", ["push", "-u", "origin", inputData.branch], {
        cwd: inputData.worktreePath,
        shell: true,
      });
    } catch {
      console.warn(`⚠️ [open-pr] The push failed, or the branch was already up to date.`);
    }

    console.warn(`📦 [open-pr] Creating Pull Request...`);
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
          "Review the PR and respond with a decision: approve | request_changes | reject.",
      });
    }

    if (resumeData.decision === "reject") {
      repo.updateStatus(inputData.runId, "failed", {
        lastError: "PR rejected by reviewer",
      });
      throw new Error(`PR rejected: ${resumeData.comment ?? "no comment"}`);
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
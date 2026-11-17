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

export const OpenPrInputSchema = z.object({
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
  // Default keeps runs suspended by older builds resumable.
  attempts: z.number().default(0),
  commitSha: z.string().optional(),
});

export const openPrStep = createStep({
  id: "open-pr",
  inputSchema: OpenPrInputSchema,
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
      // No `shell: true`: args must reach git verbatim. A shell would re-split
      // refs and messages that contain spaces or shell metacharacters.
      await execFileAsync("git", ["push", "-u", "origin", inputData.branch], {
        cwd: inputData.worktreePath,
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
        { cwd: inputData.worktreePath }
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

    const prTitle = inputData.gateError
      ? `⚠️ [GATES FAILED] ${inputData.title}`
      : inputData.title;
    const prBody = inputData.gateError
      ? `${inputData.body}\n\n### 🚨 Quality gates failed after ${inputData.attempts} attempt(s):\n\`\`\`\n${inputData.gateError}\n\`\`\`\n\nThe branch is kept for inspection. Fix the issues and re-run the task.`
      : inputData.body;

    if (existingPr) {
      console.warn(
        `ℹ️ [open-pr] PR already exists (#${existingPr.number}). Reusing and updating it.`
      );
      prNumber = existingPr.number;
      prUrl = existingPr.url;

      try {
        // `--title`/`--body` carry free text. Passing the args array straight to
        // `gh` (no shell) keeps a multi-word title as one argument; with
        // `shell: true` Windows splits it and `gh` rejects `pr edit` with
        // "accepts at most 1 arg(s), received N".
        await execFileAsync(
          "gh",
          [
            "pr", "edit", String(prNumber),
            "--title", prTitle,
            "--body", prBody,
          ],
          { cwd: inputData.worktreePath }
        );
      } catch (err) {
        console.warn(
          `⚠️ [open-pr] Could not update the existing PR: ${(err as Error).message}`
        );
      }
    } else {
      try {
        const { stdout: log } = await execFileAsync(
          "git",
          ["log", `origin/${inputData.baseBranch}..HEAD`, "--oneline"],
          { cwd: inputData.worktreePath }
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
        title: prTitle,
        body: prBody,
      });
      prNumber = pr.number;
      prUrl = pr.url;
    }

    if (inputData.gateError) {
      repo.updateStatus(inputData.runId, "failed", {
        pullRequestNumber: prNumber,
        pullRequestUrl: prUrl,
        commitSha: inputData.commitSha,
        attempts: inputData.attempts,
        lastError: inputData.gateError,
      });

      throw new Error(
        `Quality gates failed after ${inputData.attempts} attempt(s). The branch and PR ${prUrl} were kept for inspection.\n\n${inputData.gateError}`
      );
    }

    repo.updateStatus(inputData.runId, "awaiting-review", {
      pullRequestNumber: prNumber,
      pullRequestUrl: prUrl,
      commitSha: inputData.commitSha,
      attempts: inputData.attempts,
      lastError: null,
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
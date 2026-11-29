import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { EngineFailureError, FailureSourceSchema } from "../../../engine/failures/failure";
import { getPrAdapter, getTaskRunRepository } from "../../../engine/registry";
import { GateErrorSchema, type GateError } from "../../../engine/schemas";
import { clearGateError, readTaskForRun } from "../tasks";
import { writeStopFailureReport } from "../failure-report";

const execFileAsync = promisify(execFile);

interface GhPrListResult {
  number: number;
  url: string;
  state: string;
}

function renderFailureHistory(gateErrors: GateError[], fallback: string): string {
  if (gateErrors.length === 0) {
    return `\`\`\`\n${fallback}\n\`\`\``;
  }

  return gateErrors
    .map((gateError, index) => {
      const command = gateError.command ? ` (${gateError.command})` : "";
      return `${index + 1}. [${gateError.source}] ${gateError.gate}${command}\n\`\`\`\n${gateError.summary}\n\`\`\``;
    })
    .join("\n\n");
}

async function closeOpenPullRequests(worktreePath: string, branch: string): Promise<void> {
  try {
    const { stdout } = await execFileAsync(
      "gh",
      ["pr", "list", "--head", branch, "--state", "open", "--json", "number"],
      { cwd: worktreePath },
    );
    const pullRequests = JSON.parse(stdout) as Array<{ number: number }>;
    for (const pullRequest of pullRequests) {
      await execFileAsync(
        "gh",
        [
          "pr",
          "close",
          String(pullRequest.number),
          "--comment",
          "Closed automatically because the workflow stopped on an engine or workflow failure.",
        ],
        { cwd: worktreePath },
      );
    }
  } catch (error) {
    console.warn(`⚠️ [open-pr] Could not close the existing PR: ${(error as Error).message}`);
  }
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
  gateErrors: z.array(GateErrorSchema).default([]),
  failureSource: FailureSourceSchema.optional(),
  pageId: z.string().optional(),
  sectionId: z.string().optional(),
  changeId: z.string(),
  taskId: z.string(),
  attempts: z.number().default(0),
  commitSha: z.string().optional(),
});

export const openPrStep = createStep({
  id: "open-pr",
  inputSchema: OpenPrInputSchema,
  outputSchema: z.object({
    runId: z.string(),
    prNumber: z.number().optional(),
    prUrl: z.string().optional(),
    completedWithoutPr: z.boolean().default(false),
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
        throw new Error(`Resume called but no PR data found for run ${inputData.runId}.`);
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
        completedWithoutPr: false,
        changeId: inputData.changeId,
        taskId: inputData.taskId,
      };
    }

    if (inputData.gateError && inputData.failureSource !== "code") {
      const source = inputData.failureSource === "engine" ? "engine" : "workflow";
      await closeOpenPullRequests(inputData.worktreePath, inputData.branch);
      const latest = inputData.gateErrors.at(-1);
      await writeStopFailureReport({
        source,
        runId: inputData.runId,
        taskId: inputData.taskId,
        attempt: inputData.attempts,
        round: 0,
        gate: latest?.gate ?? source,
        command: latest?.command,
        summary: inputData.gateError,
        worktreePath: inputData.worktreePath,
        branch: inputData.branch,
        commitSha: inputData.commitSha,
        gateErrors: inputData.gateErrors,
        stdout: latest?.stdout,
        stderr: latest?.stderr,
        artifacts: latest?.artifacts,
      });

      const summary =
        source === "engine"
          ? `Engine failure after ${inputData.attempts} attempt(s). No pull request was created because this is an environment or template failure, not a product-code failure. Fix the template or task environment before rerunning. Worktree: ${inputData.worktreePath}\n\n${inputData.gateError}`
          : `Workflow failure after ${inputData.attempts} attempt(s). No pull request was created because the workflow stopped before review. Inspect the failure report before rerunning. Worktree: ${inputData.worktreePath}\n\n${inputData.gateError}`;

      repo.updateStatus(inputData.runId, "failed", {
        attempts: inputData.attempts,
        lastError: inputData.gateError,
        failureSource: source,
        failureHistory: inputData.gateErrors,
      });

      if (source === "engine") {
        throw new EngineFailureError({
          gate: latest?.gate ?? "engine",
          summary,
        });
      }

      throw new Error(summary);
    }

    const task = await readTaskForRun(inputData.changeId, inputData.taskId);

    const completeWithoutPr = async () => {
      await clearGateError(inputData.worktreePath);
      repo.updateStatus(inputData.runId, "completed", {
        attempts: inputData.attempts,
        ...(inputData.commitSha ? { commitSha: inputData.commitSha } : {}),
        lastError: null,
        failureSource: null,
        failureHistory: null,
      });
      return {
        runId: inputData.runId,
        completedWithoutPr: true,
        changeId: inputData.changeId,
        taskId: inputData.taskId,
      };
    };

    if (task?.reportOnly) {
      console.warn(
        `ℹ️ [open-pr] Task ${inputData.taskId} is report-only. Completing without a pull request.`,
      );
      return await completeWithoutPr();
    }

    if (!inputData.commitSha && task?.allowEmpty) {
      try {
        const { stdout } = await execFileAsync(
          "git",
          ["rev-list", "--count", `origin/${inputData.baseBranch}..HEAD`],
          { cwd: inputData.worktreePath },
        );
        if (Number(stdout.trim()) === 0) {
          console.warn(
            `ℹ️ [open-pr] Task ${inputData.taskId} produced no changes. Completing without a pull request.`,
          );
          return await completeWithoutPr();
        }
      } catch (error) {
        const summary = `Could not compare the branch with "${inputData.baseBranch}": ${(error as Error).message}`;
        repo.updateStatus(inputData.runId, "failed", {
          attempts: inputData.attempts,
          lastError: inputData.gateError ?? summary,
          failureSource: "engine",
          failureHistory: inputData.gateErrors,
        });
        throw new EngineFailureError({ gate: "git", summary, cause: error });
      }
    }

    if (!inputData.commitSha) {
      const summary =
        inputData.gateError ??
        "No commit was produced. A pull request cannot be created from an unchanged branch.";
      repo.updateStatus(inputData.runId, "failed", {
        attempts: inputData.attempts,
        lastError: summary,
        failureSource: inputData.failureSource,
        failureHistory: inputData.gateErrors,
      });
      throw new Error(
        `No pull request was created because the task produced no commit. The worktree and branch were kept for inspection.\n\n${summary}`,
      );
    }

    try {
      const { stdout: ahead } = await execFileAsync(
        "git",
        ["rev-list", "--count", `origin/${inputData.baseBranch}..HEAD`],
        { cwd: inputData.worktreePath },
      );
      if (Number(ahead.trim()) === 0) {
        throw new Error(
          `Branch "${inputData.branch}" has no commits ahead of "${inputData.baseBranch}".`,
        );
      }
    } catch (error) {
      if ((error as Error).message.includes("has no commits ahead")) {
        repo.updateStatus(inputData.runId, "failed", {
          attempts: inputData.attempts,
          lastError: inputData.gateError ?? (error as Error).message,
          failureSource: inputData.failureSource,
          failureHistory: inputData.gateErrors,
        });
        throw error;
      }

      const summary = `Could not compare the branch with "${inputData.baseBranch}": ${(error as Error).message}`;
      repo.updateStatus(inputData.runId, "failed", {
        attempts: inputData.attempts,
        lastError: inputData.gateError ?? summary,
        failureSource: "engine",
        failureHistory: inputData.gateErrors,
      });
      throw new EngineFailureError({ gate: "git", summary, cause: error });
    }

    console.warn(`🚀 [open-pr] Pushing branch ${inputData.branch}...`);
    try {
      await execFileAsync("git", ["push", "-u", "origin", inputData.branch], {
        cwd: inputData.worktreePath,
      });
    } catch (error) {
      const summary = `Could not push branch "${inputData.branch}" to origin: ${(error as Error).message}`;
      repo.updateStatus(inputData.runId, "failed", {
        attempts: inputData.attempts,
        lastError: inputData.gateError ?? summary,
        failureSource: "engine",
        failureHistory: inputData.gateErrors,
      });
      throw new EngineFailureError({ gate: "git", summary, cause: error });
    }

    try {
      const [{ stdout: head }, { stdout: remote }] = await Promise.all([
        execFileAsync("git", ["rev-parse", "HEAD"], { cwd: inputData.worktreePath }),
        execFileAsync("git", ["ls-remote", "--heads", "origin", inputData.branch], {
          cwd: inputData.worktreePath,
        }),
      ]);
      const remoteSha = remote.trim().split(/\s+/)[0];
      if (!remoteSha || remoteSha !== head.trim()) {
        throw new Error(
          `Remote branch "${inputData.branch}" is at "${remoteSha ?? "missing"}" but HEAD is "${head.trim()}".`,
        );
      }
    } catch (error) {
      const summary = `The pushed branch could not be verified: ${(error as Error).message}`;
      repo.updateStatus(inputData.runId, "failed", {
        attempts: inputData.attempts,
        lastError: inputData.gateError ?? summary,
        failureSource: "engine",
        failureHistory: inputData.gateErrors,
      });
      throw new EngineFailureError({ gate: "git", summary, cause: error });
    }

    let existingPr: GhPrListResult | null = null;
    try {
      const { stdout } = await execFileAsync(
        "gh",
        ["pr", "list", "--head", inputData.branch, "--state", "open", "--json", "number,url,state"],
        { cwd: inputData.worktreePath },
      );
      const list = JSON.parse(stdout) as GhPrListResult[];
      if (list.length > 0) {
        existingPr = list[0];
      }
    } catch (err) {
      console.warn(`⚠️ [open-pr] Could not check for existing PR: ${(err as Error).message}`);
    }

    let prNumber: number;
    let prUrl: string;

    const prTitle = inputData.gateError ? `⚠️ [GATES FAILED] ${inputData.title}` : inputData.title;
    const prBody = inputData.gateError
      ? [
          inputData.body,
          `### 🚨 Quality gates failed after ${inputData.attempts} attempt(s)`,
          renderFailureHistory(inputData.gateErrors, inputData.gateError),
          "The branch is kept for inspection. Fix the issues and re-run the task.",
        ].join("\n\n")
      : inputData.body;

    if (existingPr) {
      console.warn(
        `ℹ️ [open-pr] PR already exists (#${existingPr.number}). Reusing and updating it.`,
      );
      prNumber = existingPr.number;
      prUrl = existingPr.url;

      try {
        await execFileAsync(
          "gh",
          ["pr", "edit", String(prNumber), "--title", prTitle, "--body", prBody],
          { cwd: inputData.worktreePath },
        );
      } catch (err) {
        console.warn(`⚠️ [open-pr] Could not update the existing PR: ${(err as Error).message}`);
      }
    } else {
      try {
        const { stdout: log } = await execFileAsync(
          "git",
          ["log", `origin/${inputData.baseBranch}..HEAD`, "--oneline"],
          { cwd: inputData.worktreePath },
        );
        if (!log.trim()) {
          throw new Error(
            `Branch "${inputData.branch}" has no commits ahead of "${inputData.baseBranch}". Cannot create empty PR.`,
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
        failureSource: inputData.failureSource,
        failureHistory: inputData.gateErrors,
      });

      throw new Error(
        `Quality gates failed after ${inputData.attempts} attempt(s). The branch and PR ${prUrl} were kept for inspection.\n\n${inputData.gateError}`,
      );
    }

    await clearGateError(inputData.worktreePath);

    repo.updateStatus(inputData.runId, "awaiting-review", {
      pullRequestNumber: prNumber,
      pullRequestUrl: prUrl,
      commitSha: inputData.commitSha,
      attempts: inputData.attempts,
      lastError: null,
      failureSource: null,
      failureHistory: null,
    });

    return await suspend({
      reason: "awaiting-review",
      prNumber,
      prUrl,
      completedWithoutPr: false,
      instructions: "Review the PR and resume with decision: approve | request_changes | reject.",
    });
  },
});

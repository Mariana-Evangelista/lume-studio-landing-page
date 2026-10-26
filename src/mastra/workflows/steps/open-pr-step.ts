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
  retries: 3,
  execute: async ({ inputData, resumeData, suspend }) => {
    const prAdapter = getPrAdapter();
    const repo = getTaskRunRepository();

  
    if (!resumeData) {
      console.warn(`🚀 [open-pr] Fazendo push da branch ${inputData.branch}...`);
      try {
        await execFileAsync("git", ["push", "-u", "origin", inputData.branch], {
          cwd: inputData.worktreePath,
          shell: true,
        });
      } catch {
        console.warn(`⚠️ [open-pr] Push falhou ou a branch já estava atualizada.`);
      }

      console.warn(`📦 [open-pr] Criando Pull Request...`);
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

      console.warn(`🛑 [open-pr] PR criada (#${pr.number}). Suspendendo o workflow...`);
      return await suspend({
        reason: "awaiting-review",
        prNumber: pr.number,
        prUrl: pr.url,
        instructions: "Revise a PR no GitHub, faça o merge e depois retome o workflow.",
      });
    }

  
    const taskRun = repo.findById(inputData.runId);
    if (!taskRun || !taskRun.pullRequestNumber) {
      throw new Error("TaskRun ou pullRequestNumber não encontrado no banco.");
    }

    if (resumeData.decision === "reject") {
      repo.updateStatus(inputData.runId, "failed", { lastError: "PR rejected by reviewer" });
      throw new Error(`PR rejeitada: ${resumeData.comment ?? "sem comentário"}`);
    }

    if (resumeData.decision === "request_changes") {
      repo.updateStatus(inputData.runId, "changes-requested", { lastError: resumeData.comment });
      throw new Error("changes-requested");
    }

    repo.updateStatus(inputData.runId, "approved");
    
    console.warn(`✅ [open-pr] Workflow aprovado. Avançando para verificação de merge...`);

    return {
      runId: inputData.runId,
      prNumber: taskRun.pullRequestNumber,
      prUrl: taskRun.pullRequestUrl!,
    };
  },
});
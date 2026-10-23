// src/mastra/workflows/steps/run-gates-step.ts
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";

export const runGatesStep = createStep({
  id: "run-gates",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    commitSha: z.string().optional(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseBranch: z.string(),   
    title: z.string(),        
    body: z.string(),         
    changeId: z.string(),
    taskId: z.string(),
    commitSha: z.string().optional(),
  }),
  execute: async () => {
    // TODO(Fase 4): rodar lint, typecheck, build, Playwright, SEO, visual, security.
    // Se falhar: enviar ValidationFailure ao self-healing (max 3 tentativas).
    // Se passar: derivar o payload de PR e retornar.

    // Quando a Fase 4 estiver implementada, o trecho de derivação é este:
    // const pageSpec = inputData.pageSpec as { project?: { name?: string } } | undefined;
    // const projectName = pageSpec?.project?.name ?? inputData.projectId;

    // const title = `feat(${inputData.projectId}): ${inputData.taskId} — ${projectName}`;
    // const body = [
    //   `Task \`${inputData.taskId}\` da change \`${inputData.changeId}\`.`,
    //   ``,
    //   `- Projeto: ${projectName}`,
    //   `- Branch: \`${inputData.branch}\``,
    //   `- Worktree: \`${inputData.worktreePath}\``,
    //   ``,
    //   `Gerado pelo motor de landing pages.`,
    // ].join("\n");

    throw new Error("runGatesStep: Fase 4 not implemented");

  },
});
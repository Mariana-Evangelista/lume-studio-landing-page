import { createStep } from "@mastra/core/workflows";
import { z } from "zod";

export const implementTaskStep = createStep({
  id: "implement-task",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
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
    commitSha: z.string().optional(),
  }),
  execute: async () => {
    // TODO(Fase 3): chamar agent `astro-builder` com RequestContext contendo
    // worktreePath, taskId, changeId e as skills aplicáveis.
    // Depois: git add + git commit no worktree, e retornar commitSha.
    throw new Error("implementTaskStep: Fase 3 not implemented.");
  },
});
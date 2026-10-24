import { createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import { openPrStep } from "./steps/open-pr-step";
import { verifyMergeStep } from "./steps/verify-merge-step";
import { archiveStep } from "./steps/archive-step";
import { runGatesStep } from "./steps/run-gates-step";
import { validateSpecStep } from "./steps/validate-spec-step";
import { createWorktreeStep } from "./steps/create-worktree-step";
import { implementTaskStep } from "./steps/implement-task-step";
import { createChangeStep } from "./steps/create-change-step";
import { analyzeVisualStep } from "./steps/analyze-visual-step";

export const landingPageWorkflow = createWorkflow({
  id: "landing-page-workflow",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),  
    changeId: z.string(),
    taskId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
})
  .then(validateSpecStep)
  .then(createChangeStep)
  .then(createWorktreeStep)
  .then(analyzeVisualStep)
  .then(implementTaskStep)
  .then(runGatesStep)
  .then(openPrStep)
  .then(verifyMergeStep)
  .then(archiveStep)
  .commit();
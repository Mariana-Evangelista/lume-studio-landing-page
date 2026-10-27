import { createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import { openPrStep } from "./steps/open-pr-step";
import { verifyMergeStep } from "./steps/verify-merge-step";
import { archiveStep } from "./steps/archive-step";
import { validateSpecStep } from "./steps/validate-spec-step";
import { createWorktreeStep } from "./steps/create-worktree-step";
import { createChangeStep } from "./steps/create-change-step";
import { analyzeVisualStep } from "./steps/analyze-visual-step";
import { createDelayStep } from "./steps/delay-step";
import { visualTreeSchema } from "../agents/visual-analyzer";
import { finalCheckStep, initLoopStep } from "./steps/loop-steps";
import { implementAndGateStep } from "./steps/implement-and-gate-step";
import { runBehaviorGateStep } from "./steps/run-behavior-gate-step";
import { runVisualGateStep } from "./steps/run-visual-gate-step";

const analyzeVisualOutputSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
  changeId: z.string(),
  taskId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseRef: z.string(),
  visualTree: visualTreeSchema,
});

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
  retryConfig: {
    attempts: 2,      
    delay: 5000,      
  },
})
  .then(validateSpecStep)
  .then(createChangeStep)
  .then(createWorktreeStep)
  .then(analyzeVisualStep)
  .then(createDelayStep(3000, analyzeVisualOutputSchema))
  .then(initLoopStep)
  .dowhile(
    implementAndGateStep, 
    async ({ inputData }) => {
      return !!inputData.gateError && inputData.attempts < 3;
    }    
  )
  .then(finalCheckStep)
  .then(runBehaviorGateStep) 
  .then(runVisualGateStep)
  .then(openPrStep)
  .then(verifyMergeStep)
  .then(archiveStep)
  .commit();
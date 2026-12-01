import { createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { shouldRetryFailure } from "../../engine/failures/failure";
import { validateSpecStep } from "./steps/validate-spec-step";
import { designManifestStep } from "./steps/design-manifest-step";
import { createChangeStep } from "./steps/create-change-step";
import { parseTasksStep } from "./steps/parse-tasks-step";
import { createWorktreeStep } from "./steps/create-worktree-step";
import { materializeWorktreeStep } from "./steps/materialize-worktree-step";
import { initLoopStep, finalCheckStep } from "./steps/loop-steps";
import { implementAndGateStep } from "./steps/implement-and-gate-step";
import { runBehaviorGateStep } from "./steps/run-behavior-gate-step";
import { runVisualGateStep } from "./steps/run-visual-gate-step";
import { openPrStep } from "./steps/open-pr-step";
import { verifyMergeStep } from "./steps/verify-merge-step";
import { archiveStep } from "./steps/archive-step";
import { markTaskDoneStep } from "./steps/mark-task-done-step";

export const websitesWorkflow = createWorkflow({
  id: "websites-workflow",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
  retryConfig: {
    attempts: 0,
    delay: 5000,
  },
})
  .then(validateSpecStep)
  .then(designManifestStep)
  .then(createChangeStep)
  .then(parseTasksStep)
  .then(createWorktreeStep)
  .then(materializeWorktreeStep)
  .then(initLoopStep)
  .dowhile(
    implementAndGateStep,
    async ({ inputData }) =>
      !!inputData.gateError &&
      inputData.retryable !== false &&
      shouldRetryFailure({
        attempts: inputData.attempts,
        failureSource: inputData.failureSource,
        retryable: inputData.retryable,
      }),
  )
  .then(finalCheckStep)
  .then(runBehaviorGateStep)
  .then(runVisualGateStep)
  .then(openPrStep)
  .then(verifyMergeStep)
  .then(markTaskDoneStep)
  .then(archiveStep)
  .commit();

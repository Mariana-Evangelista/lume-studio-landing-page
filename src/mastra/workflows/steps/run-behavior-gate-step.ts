import { createStep } from "@mastra/core/workflows";
import { getTaskRunRepository } from "../../../engine/registry";
import { runBehaviorGate } from "./behavior-gate";
import { FinalGateSchema } from "./loop-steps";
import { writeGateError, readTaskForRun } from "../tasks";
import { toGateError } from "./gate-utils";

export const runBehaviorGateStep = createStep({
  id: "run-behavior-gate",
  inputSchema: FinalGateSchema,
  outputSchema: FinalGateSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    if (inputData.gateError) {
      console.warn("⏭️ [run-behavior-gate] Skipping tests due to previous code failures.");
      return inputData;
    }

    if (inputData.runtimeValidated) {
      console.warn("⏭️ [run-behavior-gate] Skipping: runtime gates already passed in implement-and-gate.");
      return inputData;
    }

    const task = await readTaskForRun(inputData.changeId, inputData.taskId);
    if (task?.reportOnly) {
      console.warn("⏭️ [run-behavior-gate] Skipping: report-only task.");
      return inputData;
    }

    console.warn("🎭 [run-behavior-gate] Running Playwright e2e suite (webServer managed)...");

    const result = await runBehaviorGate(inputData.worktreePath);
    if (result.ok) {
      console.warn("✅ [run-behavior-gate] Behavior validated.");
      return inputData;
    }

    console.warn("⚠️ [run-behavior-gate] Behavior test failed.");
    const recorded =
      result.gateError ??
      toGateError({
        gate: "behavior",
        command: result.command,
        summary: result.summary,
      });
    const gateError = {
      ...recorded,
      attempt: inputData.attempts > 0 ? inputData.attempts : undefined,
      recordedAt: recorded.recordedAt ?? new Date().toISOString(),
    };
    const gateErrors = await writeGateError(inputData.worktreePath, gateError);
    getTaskRunRepository().updateStatus(inputData.runId, "failed", {
      attempts: inputData.attempts,
      lastError: result.summary,
      failureSource: gateError.source,
      failureHistory: gateErrors,
    });

    return {
      ...inputData,
      gateError: result.summary,
      gateErrors,
      failureSource: gateError.source,
    };
  },
});

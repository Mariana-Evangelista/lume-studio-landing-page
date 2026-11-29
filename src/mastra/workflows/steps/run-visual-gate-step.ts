import { createStep } from "@mastra/core/workflows";
import { getTaskRunRepository } from "../../../engine/registry";
import type { GateError } from "../../../engine/schemas/gate-error";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";
import { FinalGateSchema } from "./loop-steps";
import { writeGateError, readTaskForRun } from "../tasks";
import { toGateError } from "./gate-utils";
import { runVisualGate } from "./visual-gate";

export const runVisualGateStep = createStep({
  id: "run-visual-gate",
  inputSchema: FinalGateSchema,
  outputSchema: FinalGateSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    if (inputData.gateError) {
      console.warn("⏭️ [run-visual-gate] Skipping visual comparison due to previous failures.");
      return inputData;
    }

    if (inputData.runtimeValidated) {
      console.warn("⏭️ [run-visual-gate] Skipping: runtime gates already passed in implement-and-gate.");
      return inputData;
    }

    const task = await readTaskForRun(inputData.changeId, inputData.taskId);
    if (task?.reportOnly) {
      console.warn("⏭️ [run-visual-gate] Skipping: report-only task.");
      return inputData;
    }

    const normalized = normalizePageSpec(inputData.pageSpec);
    if (!normalized.success) {
      const message = normalized.errors
        .map((error) => `[${error.path}] ${error.message}`)
        .join("\n");
      const summary = `Visual Gate error: invalid PageSpec.\n${message}`;
      const gateError = toGateError({
        gate: "visual",
        command: "normalizePageSpec",
        summary,
        source: "engine",
      });
      const gateErrors = await writeGateError(inputData.worktreePath, gateError);
      getTaskRunRepository().updateStatus(inputData.runId, "failed", {
        attempts: inputData.attempts,
        lastError: summary,
        failureSource: "engine",
        failureHistory: gateErrors,
      });
      return {
        ...inputData,
        gateError: summary,
        gateErrors,
        failureSource: "engine" as const,
      };
    }

    const result = await runVisualGate({
      worktreePath: inputData.worktreePath,
      pageSpec: normalized.data,
      pageId: inputData.pageId,
      sectionId: inputData.sectionId,
    });

    for (const warning of result.warnings) {
      console.warn(`⚠️ [run-visual-gate] ${warning}`);
    }

    if (!result.ok) {
      const recorded =
        result.gateError ??
        toGateError({
          gate: "visual",
          command: "prototype-section-compare",
          summary: result.summary,
        });
      const gateError: GateError = {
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
      console.warn(
        `⚠️ [run-visual-gate] Visual validation failed for section "${inputData.sectionId}".`,
      );
      return {
        ...inputData,
        gateError: `Visual Gate error (${inputData.sectionId}): ${result.summary}`,
        gateErrors,
        failureSource: gateError.source,
      };
    }

    if (result.status === "skipped") {
      console.warn(`⏭️ [run-visual-gate] ${result.summary}`);
    } else {
      console.warn(`✅ [run-visual-gate] ${result.summary}`);
    }

    return inputData;
  },
});

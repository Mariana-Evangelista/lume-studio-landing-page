import { createStep } from "@mastra/core/workflows";
import { runBehaviorGate } from "./behavior-gate";
import { FinalGateSchema } from "./loop-steps";
import { writeGateError } from "../tasks";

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

    console.warn("🎭 [run-behavior-gate] Running Playwright e2e suite (webServer managed)...");

    const result = await runBehaviorGate(inputData.worktreePath);
    if (result.ok) {
      console.warn("✅ [run-behavior-gate] Behavior validated.");
      return inputData;
    }

    console.warn("⚠️ [run-behavior-gate] Behavior test failed.");
    if (result.gateError) {
      await writeGateError(inputData.worktreePath, result.gateError);
    }

    return {
      ...inputData,
      gateError: result.summary,
    };
  },
});

import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { FinalGateSchema } from "./loop-steps";

const execFileAsync = promisify(execFile);

export const runBehaviorGateStep = createStep({
  id: "run-behavior-gate",
  inputSchema: FinalGateSchema,
  outputSchema: FinalGateSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    console.warn("🎭 [run-behavior-gate] Running Playwright (webServer managed)...");

    try {
      await execFileAsync("npx", ["playwright", "test", "tests/project/e2e/behavior-smoke.spec.ts"], {
        cwd: inputData.worktreePath,
        shell: true,
        timeout: 120_000,
      });

      console.warn("✅ [run-behavior-gate] Behavior validated.");
      return inputData;
    } catch (err) {
      const error = err as { stdout?: string; stderr?: string };
      throw new Error(
        `Behavior Gate failed:\n${error.stdout}\n${error.stderr}`,
        { cause: err }
      );
    }
  },
});
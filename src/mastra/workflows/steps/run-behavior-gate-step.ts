import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import z from "zod";

const execFileAsync = promisify(execFile);

const GateSchema = z.object({
  runId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseBranch: z.string(),
  title: z.string(),
  body: z.string(),
  pageSpec: z.any(),
  gateError: z.string().optional(),
});

export const runBehaviorGateStep = createStep({
  id: "run-behavior-gate",
  inputSchema: GateSchema,
  outputSchema: GateSchema,
  retries: 0,
  execute: async ({ inputData }) => {

    if (inputData.gateError) {
      console.warn("⏭️ [run-behavior-gate] Skipping tests due to previous code failures.");
      return inputData;
    }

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
      console.warn("⚠️ [run-behavior-gate] Behavior test failed.");
      
       return {
        ...inputData,
        gateError: `Behavior Gate failed:\n${error.stdout}\n${error.stderr}`,
      };
    }
  },
});
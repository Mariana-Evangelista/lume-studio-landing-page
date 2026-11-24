import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GateError } from "../../../engine/schemas";
import { existingArtifacts, toGateError } from "./gate-utils";

const execFileAsync = promisify(execFile);

export const BEHAVIOR_GATE_COMMAND = "npx playwright test tests/project/e2e";

export type GateRunResult = {
  ok: boolean;
  command: string;
  summary: string;
  gateError?: GateError;
};

export async function runBehaviorGate(worktreePath: string): Promise<GateRunResult> {
  try {
    await execFileAsync("npx", ["playwright", "test", "tests/project/e2e"], {
      cwd: worktreePath,
      shell: true,
      timeout: 300_000,
      maxBuffer: 20 * 1024 * 1024,
    });

    return {
      ok: true,
      command: BEHAVIOR_GATE_COMMAND,
      summary: "Behavior gate passed.",
    };
  } catch (error) {
    const artifacts = existingArtifacts(worktreePath, [
      "test-results",
      "playwright-report",
    ]);
    const gateError = toGateError({
      gate: "behavior",
      command: BEHAVIOR_GATE_COMMAND,
      error,
      artifacts,
    });

    return {
      ok: false,
      command: BEHAVIOR_GATE_COMMAND,
      summary: gateError.summary,
      gateError,
    };
  }
}

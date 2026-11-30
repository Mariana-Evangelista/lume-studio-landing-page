import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { GateError } from "../../engine/schemas";

export type StopFailureSource = "engine" | "workflow";

export type StopFailureReportInput = {
  source: StopFailureSource;
  runId: string;
  taskId: string;
  attempt: number;
  round: number;
  gate: string;
  command?: string;
  summary: string;
  worktreePath: string;
  branch?: string;
  commitSha?: string;
  gateErrors: GateError[];
  stdout?: string;
  stderr?: string;
  artifacts?: string[];
  agentResponse?: string;
  agentSessionId?: string;
  retryable?: boolean;
  nextAction?: string;
};

export type StopFailureReport = StopFailureReportInput & {
  recordedAt: string;
  nextAction: string;
};

export async function writeStopFailureReport(input: StopFailureReportInput): Promise<void> {
  const retryable = input.retryable ?? input.gateErrors.at(-1)?.diagnostics?.retryable;
  const report: StopFailureReport = {
    ...input,
    ...(retryable !== undefined ? { retryable } : {}),
    recordedAt: new Date().toISOString(),
    nextAction: input.nextAction ?? failureNextAction(input),
  };
  const fileName = `${input.source}-failure.json`;

  await writeJson(join(input.worktreePath, ".workflow", fileName), report);
  await writeJson(
    join(process.cwd(), "data", `${input.source}-failures`, `${input.runId}.json`),
    report,
  );
}

export function failureNextAction(
  input: Pick<StopFailureReportInput, "source" | "gate" | "gateErrors" | "retryable">,
): string {
  const retryable = input.retryable ?? input.gateErrors.at(-1)?.diagnostics?.retryable ?? false;

  if (retryable) {
    return "Retry the run when the OpenCode ACP service is reachable. Startup failed before the agent ran, so no task work was lost; the worktree and previous changes are preserved.";
  }

  if (input.gate === "agent-startup") {
    return "Fix the OpenCode ACP agent configuration or environment before rerunning. Startup failed before the agent ran; the worktree is preserved.";
  }

  return input.source === "engine"
    ? "Fix the template or task environment before rerunning. No pull request is created for engine failures."
    : "Inspect the workflow failure before rerunning. No pull request is created for workflow failures.";
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true }).catch(() => undefined);
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8").catch((error) => {
    console.warn(`⚠️ Could not write failure report ${path}: ${(error as Error).message}`);
  });
}

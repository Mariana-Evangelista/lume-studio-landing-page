import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { scanAiTraces } from "../../../engine/checks/ai-traces";
import { classifyFailure, type FailureSource } from "../../../engine/failures/failure";
import type { PageSpecV2 } from "../../../engine/schemas";
import { runBehaviorGate } from "./behavior-gate";
import { scanCode, scanSeo } from "./gate-utils";
import { runVisualGate } from "./visual-gate";

const execFileAsync = promisify(execFile);
const OUTPUT_LIMIT = 8000;

export function handoffFailureSource(previousResults?: GateResult[]): FailureSource {
  return previousResults?.some((result) => result.status === "failed" && result.source === "code")
    ? "code"
    : "workflow";
}

export type GateStatus = "passed" | "failed" | "skipped";

export type GateResult = {
  gate: string;
  command: string;
  status: GateStatus;
  exitCode?: number;
  summary?: string;
  stdout?: string;
  stderr?: string;
  skippedReason?: string;
  source?: FailureSource;
};

export type GateReport = {
  attempt: number;
  round: number;
  createdAt: string;
  results: GateResult[];
};

export type GateFailure = {
  gate: string;
  command: string;
  summary: string;
  source: FailureSource;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
};

function truncate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.length > OUTPUT_LIMIT ? `${value.slice(0, OUTPUT_LIMIT)}\n…output truncated` : value;
}

function errorOutput(error: unknown): {
  message: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
} {
  const value = error as {
    message?: string;
    stdout?: string;
    stderr?: string;
    code?: number | string;
  };
  const message =
    [value?.message, value?.stdout, value?.stderr].filter(Boolean).join("\n") || "Gate failed.";
  return {
    message: truncate(message) ?? "Gate failed.",
    stdout: truncate(value?.stdout),
    stderr: truncate(value?.stderr),
    exitCode: typeof value?.code === "number" ? value.code : undefined,
  };
}

async function runCommandGate(
  gate: string,
  command: string,
  args: string[],
  cwd: string,
): Promise<GateResult> {
  const label = [command, ...args].join(" ");
  try {
    const result = await execFileAsync(command, args, {
      cwd,
      shell: true,
      timeout: 300_000,
      maxBuffer: 20 * 1024 * 1024,
    });
    return {
      gate,
      command: label,
      status: "passed",
      summary: `${label} passed.`,
      stdout: truncate(result.stdout),
      stderr: truncate(result.stderr),
    };
  } catch (error) {
    const output = errorOutput(error);
    return {
      gate,
      command: label,
      status: "failed",
      exitCode: output.exitCode,
      summary: output.message,
      stdout: output.stdout,
      stderr: output.stderr,
      source: classifyFailure({ gate, command: label, message: output.message }).source,
    };
  }
}

async function scanCodeGate(worktreePath: string, allowedLibraries: string[]): Promise<GateResult> {
  try {
    const violations = await scanCode(worktreePath, allowedLibraries);
    if (violations.length === 0) {
      return {
        gate: "code-quality",
        command: "scanCode",
        status: "passed",
        summary: "Product imports and code quality passed.",
      };
    }
    return {
      gate: "code-quality",
      command: "scanCode",
      status: "failed",
      summary: `Code quality gate failed: ${JSON.stringify(violations)}`,
      source: "code",
    };
  } catch (error) {
    const output = errorOutput(error);
    return {
      gate: "code-quality",
      command: "scanCode",
      status: "failed",
      summary: output.message,
      stdout: output.stdout,
      stderr: output.stderr,
      source: "engine",
    };
  }
}

async function scanSeoGate(worktreePath: string, pageSpec: PageSpecV2): Promise<GateResult> {
  try {
    const violations = await scanSeo(worktreePath, pageSpec);
    if (violations.length === 0) {
      return {
        gate: "seo",
        command: "scanSeo",
        status: "passed",
        summary: "SEO gate passed.",
      };
    }
    return {
      gate: "seo",
      command: "scanSeo",
      status: "failed",
      summary: `SEO gate failed: ${JSON.stringify(violations)}`,
      source: "code",
    };
  } catch (error) {
    const output = errorOutput(error);
    return {
      gate: "seo",
      command: "scanSeo",
      status: "failed",
      summary: output.message,
      stdout: output.stdout,
      stderr: output.stderr,
      source: "engine",
    };
  }
}

async function scanAiTraceGate(worktreePath: string, pageSpec: PageSpecV2): Promise<GateResult> {
  try {
    const result = await scanAiTraces(worktreePath, pageSpec);
    if (result.findings.length === 0) {
      return {
        gate: "ai-trace",
        command: "scanAiTraces",
        status: "passed",
        summary: `AI trace gate passed for ${result.scanned.length} product files.`,
      };
    }
    return {
      gate: "ai-trace",
      command: "scanAiTraces",
      status: "failed",
      summary: `AI trace gate failed: ${JSON.stringify(result.findings)}`,
      source: "code",
    };
  } catch (error) {
    const output = errorOutput(error);
    return {
      gate: "ai-trace",
      command: "scanAiTraces",
      status: "failed",
      summary: output.message,
      stdout: output.stdout,
      stderr: output.stderr,
      source: "engine",
    };
  }
}

export async function runStaticGates(
  worktreePath: string,
  pageSpec: PageSpecV2,
): Promise<GateResult[]> {
  const lint = await runCommandGate("lint", "npm", ["run", "lint"], worktreePath);
  const typecheck = await runCommandGate("typecheck", "npm", ["run", "typecheck"], worktreePath);
  const build = await runCommandGate("build", "npm", ["run", "build"], worktreePath);
  const code = await scanCodeGate(worktreePath, pageSpec.libraries.allowed);
  const seo =
    build.status === "passed"
      ? await scanSeoGate(worktreePath, pageSpec)
      : {
          gate: "seo",
          command: "scanSeo",
          status: "skipped" as const,
          skippedReason: "Build failed, so generated HTML is unavailable.",
          summary: "Skipped because the build failed.",
        };
  const aiTrace = await scanAiTraceGate(worktreePath, pageSpec);

  return [lint, typecheck, build, code, seo, aiTrace];
}

export async function runRuntimeGates(input: {
  worktreePath: string;
  pageSpec: PageSpecV2;
  pageId?: string;
  sectionId: string;
}): Promise<GateResult[]> {
  const behavior = await runBehaviorGate(input.worktreePath);
  const behaviorResult: GateResult = behavior.ok
    ? {
        gate: "behavior",
        command: behavior.command,
        status: "passed",
        summary: behavior.summary,
      }
    : {
        gate: "behavior",
        command: behavior.gateError?.command ?? behavior.command,
        status: "failed",
        summary: behavior.gateError?.summary ?? behavior.summary,
        source: behavior.gateError?.source ?? "code",
        exitCode: behavior.gateError?.exitCode,
        stdout: behavior.gateError?.stdout,
        stderr: behavior.gateError?.stderr,
      };

  const visual = await runVisualGate({
    worktreePath: input.worktreePath,
    pageSpec: input.pageSpec,
    pageId: input.pageId,
    sectionId: input.sectionId,
  });
  const visualResult: GateResult = visual.ok
    ? {
        gate: "visual",
        command: "prototype-section-compare",
        status: "passed",
        summary: visual.summary,
      }
    : {
        gate: "visual",
        command: visual.gateError?.command ?? "prototype-section-compare",
        status: "failed",
        summary: visual.gateError?.summary ?? visual.summary,
        source: visual.gateError?.source ?? "code",
        exitCode: visual.gateError?.exitCode,
        stdout: visual.gateError?.stdout,
        stderr: visual.gateError?.stderr,
      };

  return [behaviorResult, visualResult];
}

export function failedGateResults(results: GateResult[]): GateResult[] {
  return results.filter((result) => result.status === "failed");
}

export function gateFailure(results: GateResult[]): GateFailure | undefined {
  const failed = failedGateResults(results);
  if (failed.length === 0) return undefined;

  const source =
    failed.find((result) => result.source === "engine")?.source ??
    failed.find((result) => result.source === "workflow")?.source ??
    failed[0]?.source ??
    "code";
  const first = failed[0]!;

  return {
    gate: first.gate,
    command: failed.map((result) => result.command).join(", "),
    summary: failed
      .map(
        (result) => `${result.gate} (${result.command}) failed:\n${result.summary ?? "No output."}`,
      )
      .join("\n\n"),
    source,
    exitCode: first.exitCode,
    stdout: first.stdout,
    stderr: first.stderr,
  };
}

export function renderGateFailures(results: GateResult[]): string {
  return failedGateResults(results)
    .map(
      (result) =>
        `- ${result.gate} (${result.command}): ${result.summary ?? "No output."}${result.skippedReason ? ` (${result.skippedReason})` : ""}`,
    )
    .join("\n");
}

export async function writeGateReport(worktreePath: string, report: GateReport): Promise<void> {
  const directory = join(worktreePath, ".workflow");
  await mkdir(join(directory, "gate-reports"), { recursive: true });
  const content = `${JSON.stringify(report, null, 2)}\n`;
  await writeFile(join(directory, "gate-report.json"), content, "utf8");
  await writeFile(
    join(directory, "gate-reports", `attempt-${report.attempt}-round-${report.round}.json`),
    content,
    "utf8",
  );
}

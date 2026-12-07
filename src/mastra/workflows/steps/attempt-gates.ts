import { existsSync } from "node:fs";
import { exec } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { scanAiTraces } from "../../../engine/checks/ai-traces";
import { findAstroRouteCollisions } from "../../../engine/checks/astro-warnings";
import { classifyFailure, type FailureSource } from "../../../engine/failures/failure";
import type { PageSpecV2 } from "../../../engine/schemas";
import { runBehaviorGate } from "./behavior-gate";
import { scanCode, scanSeo } from "./gate-utils";
import { runVisualGate } from "./visual-gate";

const execAsync = promisify(exec);
const OUTPUT_LIMIT = 8000;

export function handoffFailureSource(previousResults?: GateResult[]): FailureSource {
  return previousResults?.some((result) => result.status === "failed" && result.source === "code")
    ? "code"
    : "workflow";
}

export type GateStatus = "passed" | "failed" | "skipped";

export type VisualGateDetail = {
  viewport: string;
  status: "passed" | "failed";
  diffRatio: number;
  heightDeltaRatio: number;
};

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
  details?: {
    viewports?: VisualGateDetail[];
  };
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
    const result = await execAsync(label, {
      cwd,
      timeout: 300_000,
      maxBuffer: 20 * 1024 * 1024,
    });
    const rawOutput = [result.stdout ?? "", result.stderr ?? ""].join("\n");
    const collisions = gate === "build" ? findAstroRouteCollisions(rawOutput) : [];

    if (collisions.length > 0) {
      return {
        gate,
        command: label,
        status: "failed",
        exitCode: 0,
        summary: `Astro route collision detected. Fix the duplicate route before merging:\n${collisions.join("\n")}`,
        stdout: truncate(result.stdout),
        stderr: truncate(result.stderr),
        source: "code",
      };
    }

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

async function runScanGate<T>(options: {
  gate: string;
  command: string;
  run: () => Promise<T>;
  passed: (value: T) => boolean;
  passedSummary: (value: T) => string;
  failedSummary: (value: T) => string;
}): Promise<GateResult> {
  try {
    const value = await options.run();
    if (options.passed(value)) {
      return {
        gate: options.gate,
        command: options.command,
        status: "passed",
        summary: options.passedSummary(value),
      };
    }
    return {
      gate: options.gate,
      command: options.command,
      status: "failed",
      summary: options.failedSummary(value),
      source: "code",
    };
  } catch (error) {
    const output = errorOutput(error);
    return {
      gate: options.gate,
      command: options.command,
      status: "failed",
      summary: output.message,
      stdout: output.stdout,
      stderr: output.stderr,
      source: "engine",
    };
  }
}

function scanCodeGate(worktreePath: string, allowedLibraries: string[]): Promise<GateResult> {
  return runScanGate({
    gate: "code-quality",
    command: "scanCode",
    run: () => scanCode(worktreePath, allowedLibraries),
    passed: (violations) => violations.length === 0,
    passedSummary: () => "Product imports and code quality passed.",
    failedSummary: (violations) => `Code quality gate failed: ${JSON.stringify(violations)}`,
  });
}

function scanSeoGate(worktreePath: string, pageSpec: PageSpecV2): Promise<GateResult> {
  return runScanGate({
    gate: "seo",
    command: "scanSeo",
    run: () => scanSeo(worktreePath, pageSpec),
    passed: (violations) => violations.length === 0,
    passedSummary: () => "SEO gate passed.",
    failedSummary: (violations) => `SEO gate failed: ${JSON.stringify(violations)}`,
  });
}

function scanAiTraceGate(worktreePath: string, pageSpec: PageSpecV2): Promise<GateResult> {
  return runScanGate({
    gate: "ai-trace",
    command: "scanAiTraces",
    run: () => scanAiTraces(worktreePath, pageSpec),
    passed: (result) => result.findings.length === 0,
    passedSummary: (result) => `AI trace gate passed for ${result.scanned.length} product files.`,
    failedSummary: (result) => `AI trace gate failed: ${JSON.stringify(result.findings)}`,
  });
}

export async function runStaticGates(
  worktreePath: string,
  pageSpec: PageSpecV2,
  context: { taskId?: string; sectionId?: string } = {},
): Promise<GateResult[]> {
  const [lint, typecheck, lockfile, routes, code, aiTrace] = await Promise.all([
    runCommandGate("lint", "npm", ["run", "lint"], worktreePath),
    runCommandGate("typecheck", "npm", ["run", "typecheck"], worktreePath),
    runCommandGate("lockfile", "npm", ["run", "check:lockfile"], worktreePath),
    runCommandGate("routes", "npm", ["run", "check:routes"], worktreePath),
    scanCodeGate(worktreePath, pageSpec.libraries.allowed),
    scanAiTraceGate(worktreePath, pageSpec),
  ]);

  const build = await runCommandGate("build", "npm", ["run", "build"], worktreePath);

  const adminTask = context.taskId?.includes("sanity-admin-studio") ?? false;
  const overridesTask = context.taskId?.includes("sanity-overrides") ?? false;
  const sectionScope =
    context.sectionId && context.sectionId !== "global" ? context.sectionId : undefined;
  const globalScope = context.taskId?.includes("e2e-and-gates") ?? false;
  const hasMotionManifest = existsSync(
    join(worktreePath, ".workflow", "design-manifests", "index.json"),
  );

  const [seo, integrations, links, motion, cta] = await Promise.all([
    build.status === "passed"
      ? scanSeoGate(worktreePath, pageSpec)
      : {
          gate: "seo",
          command: "scanSeo",
          status: "skipped" as const,
          skippedReason: "Build failed, so generated HTML is unavailable.",
          summary: "Skipped because the build failed.",
        },
    build.status === "passed" && (adminTask || overridesTask || globalScope)
      ? runCommandGate(
          "integrations",
          "npm",
          ["run", "check:integrations", "--", ...(adminTask ? [] : ["--no-admin"])],
          worktreePath,
        )
      : {
          gate: "integrations",
          command: "npm run check:integrations",
          status: "skipped" as const,
          skippedReason:
            "Build failed, or the task does not own the Sanity integration or final gates.",
          summary: "Skipped because integration output is unavailable for this task.",
        },
    build.status === "passed" && (sectionScope || globalScope)
      ? runCommandGate(
          "links",
          "npm",
          ["run", "check:links", "--", ...(sectionScope ? ["--section", sectionScope] : [])],
          worktreePath,
        )
      : {
          gate: "links",
          command: "npm run check:links",
          status: "skipped" as const,
          skippedReason: "Build failed or the task has no section scope.",
          summary: "Skipped because link evidence is unavailable for this task.",
        },
    build.status === "passed" && hasMotionManifest && (sectionScope || globalScope)
      ? runCommandGate(
          "motion",
          "npm",
          ["run", "check:motion", "--", ...(sectionScope ? ["--section", sectionScope] : [])],
          worktreePath,
        )
      : {
          gate: "motion",
          command: "npm run check:motion",
          status: "skipped" as const,
          skippedReason: "Build failed, no design manifest, or the task has no section scope.",
          summary: "Skipped because motion evidence is unavailable for this task.",
        },
    build.status === "passed" && hasMotionManifest && (sectionScope || globalScope)
      ? runCommandGate(
          "cta",
          "npm",
          ["run", "check:cta", "--", ...(sectionScope ? ["--section", sectionScope] : [])],
          worktreePath,
        )
      : {
          gate: "cta",
          command: "npm run check:cta",
          status: "skipped" as const,
          skippedReason: "Build failed, no design manifest, or the task has no section scope.",
          summary: "Skipped because CTA evidence is unavailable for this task.",
        },
  ]);

  return [lint, typecheck, lockfile, build, code, routes, seo, aiTrace, integrations, links, motion, cta];
}

export async function runRuntimeGates(input: {
  worktreePath: string;
  pageSpec: PageSpecV2;
  pageId?: string;
  sectionId: string;
  viewports?: string[];
  skipBehavior?: boolean;
  skipVisual?: boolean;
}): Promise<GateResult[]> {
  const behavior = input.skipBehavior ? undefined : await runBehaviorGate(input.worktreePath);
  const behaviorResult: GateResult = input.skipBehavior
    ? {
        gate: "behavior",
        command: "npx playwright test tests/project/e2e",
        status: "skipped",
        skippedReason: "Behavior passed earlier; final confirmation will rerun it.",
        summary: "Skipped because this runtime gate already passed.",
      }
    : behavior?.ok
      ? {
          gate: "behavior",
          command: behavior.command,
          status: "passed",
          summary: behavior.summary,
        }
      : {
          gate: "behavior",
          command: behavior?.gateError?.command ?? "npx playwright test tests/project/e2e",
          status: "failed",
          summary: behavior?.gateError?.summary ?? behavior?.summary ?? "Behavior gate failed.",
          source: behavior?.gateError?.source ?? "code",
          exitCode: behavior?.gateError?.exitCode,
          stdout: behavior?.gateError?.stdout,
          stderr: behavior?.gateError?.stderr,
        };

  const visual = input.skipVisual
    ? undefined
    : await runVisualGate({
        worktreePath: input.worktreePath,
        pageSpec: input.pageSpec,
        pageId: input.pageId,
        sectionId: input.sectionId,
        viewports: input.viewports,
      });
  const tolerance = input.pageSpec.acceptance?.visualTolerance ?? 0.1;
  const details = {
    viewports: (visual?.comparisons ?? []).map((comparison) => ({
      viewport: comparison.viewport,
      status: comparison.diffRatio > tolerance ? ("failed" as const) : ("passed" as const),
      diffRatio: comparison.diffRatio,
      heightDeltaRatio: comparison.heightDeltaRatio,
    })),
  };
  const visualResult: GateResult = input.skipVisual
    ? {
        gate: "visual",
        command: "prototype-section-compare",
        status: "skipped",
        skippedReason: "Visual gate passed earlier; final confirmation will rerun it.",
        summary: "Skipped because this runtime gate already passed.",
      }
    : visual?.ok
      ? {
          gate: "visual",
          command: "prototype-section-compare",
          status: "passed",
          summary: visual.summary,
          details,
        }
      : {
          gate: "visual",
          command: visual?.gateError?.command ?? "prototype-section-compare",
          status: "failed",
          summary: visual?.gateError?.summary ?? visual?.summary ?? "Visual gate failed.",
          source: visual?.gateError?.source ?? "code",
          exitCode: visual?.gateError?.exitCode,
          stdout: visual?.gateError?.stdout,
          stderr: visual?.gateError?.stderr,
          details,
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

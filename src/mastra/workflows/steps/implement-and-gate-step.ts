import { existsSync } from "node:fs";
import { join } from "node:path";
import { createStep } from "@mastra/core/workflows";
import type { AcpAgent } from "@mastra/acp";
import { z } from "zod";
import { applySafeAiTraceFixes } from "../../../engine/checks/ai-traces";
import {
  EngineFailureError,
  FailureSourceSchema,
  type FailureSource,
} from "../../../engine/failures/failure";
import { partitionMissingSpec } from "../../../engine/handoff/missing-spec";
import {
  CANONICAL_INDEX_PAGE_ID,
  normalizePageSpec,
} from "../../../engine/normalizers/page-spec-v2";
import { auditorReportPath, isAuditorAgent } from "../../../engine/planner/task-scope";
import { publishWorktreeBranch } from "../../../engine/git/publish-worktree-branch";
import { getTaskRunRepository } from "../../../engine/registry";
import { GateErrorSchema, type GateError, type PageSpecV2 } from "../../../engine/schemas";
import { selectAgentMode, WorkflowAgentPool } from "../../acp/agent";
import { AgentGenerationTimeoutError, runAgentGenerationWithTimeout } from "../../acp/generation";
import { AgentStartupError, runAgentStartupWithRetry } from "../../acp/startup";
import { writeStopFailureReport } from "../failure-report";
import {
  copyDesignArtifacts,
  ensureAgentWorkspace,
  readHandoffWithGrace,
  readTasksFile,
  writeAuditorHandoff,
  writeGateError,
  writeTaskBrief,
} from "../tasks";
import {
  failedGateResults,
  gateFailure,
  handoffFailureSource,
  renderGateFailures,
  runRuntimeGates,
  runStaticGates,
  writeGateReport,
  type GateResult,
} from "./attempt-gates";
import {
  agentResponseExcerpt,
  agentResponseForDetection,
  agentResponseText,
  isStepLimitReached,
} from "./agent-response";
import { commitAttemptChanges, getHeadSha, revertAttemptChanges } from "./attempt-changes";
import { toGateError } from "./gate-utils";
import {
  changedFilesSince,
  failedViewports,
  headSha,
  passedViewports,
  readValidationLedger,
  requiresGlobalConfirmation,
  writeValidationLedger,
  type ValidationLedger,
} from "./validation-ledger";
import { selectDesignManifestPath } from "./visual-gate-plan";

const agentPool = new WorkflowAgentPool();
const MAX_REPAIR_ROUNDS = 1;
const MAX_VISUAL_REPAIR_ROUNDS = 2;

async function publishAttempt(
  worktreePath: string,
  branch: string,
  attempt: number,
): Promise<void> {
  const result = await publishWorktreeBranch({ worktreePath, branch });
  if (result.pushed) {
    console.warn(`📤 [implement-and-gate] Published attempt ${attempt} to origin/${branch}.`);
    return;
  }
  if (result.reason === "push-failed" || result.reason === "branch-mismatch") {
    console.warn(
      `⚠️ [implement-and-gate] Could not publish attempt ${attempt}: ${result.detail ?? result.reason}. Push it manually with: git push origin HEAD:${branch}`,
    );
  }
}

function formatRatio(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

function failedTargets(results: GateResult[]): string {
  const targets = failedGateResults(results).map((result) => {
    if (result.gate !== "visual") {
      return result.gate;
    }
    const viewports = (result.details?.viewports ?? [])
      .filter((viewport) => viewport.status === "failed")
      .map((viewport) => viewport.viewport);
    return viewports.length > 0 ? `visual (${[...new Set(viewports)].join(", ")})` : "visual";
  });
  return [...new Set(targets)].join(", ") || "the previous failure";
}

function visualSummary(result: GateResult): string {
  const viewports = result.details?.viewports ?? [];
  const relevant =
    result.status === "failed"
      ? viewports.filter((viewport) => viewport.status === "failed")
      : viewports;
  return relevant
    .map((viewport) => {
      const ratio = `${viewport.viewport} ${formatRatio(viewport.diffRatio)}`;
      return viewport.heightDeltaRatio > 0.001
        ? `${ratio} (height delta ${formatRatio(viewport.heightDeltaRatio)})`
        : ratio;
    })
    .join(" | ");
}

function logVisualOutcome(
  results: GateResult[],
  attempt: number,
  round: number,
  label: "gate" | "confirmation" = "gate",
): void {
  const visual = results.find((result) => result.gate === "visual");
  if (!visual) {
    return;
  }

  const context = `attempt ${attempt}, round ${round}`;
  if (visual.status === "skipped") {
    console.warn(
      `🎨 [implement-and-gate] Visual ${label} skipped (${context}): previously passed viewports were reused.`,
    );
    return;
  }

  const suffix = label === "gate" && round > 0 ? " after repair" : "";
  console.warn(`🎨 [implement-and-gate] Visual ${label} ${visual.status} (${context})${suffix}`);
  const summary = visualSummary(visual);
  if (summary) {
    console.warn(`   ${summary}`);
  }
}

function isVisualOnlyFailure(results: GateResult[]): boolean {
  const failed = failedGateResults(results);
  return failed.length > 0 && failed.every((result) => result.gate === "visual");
}

async function persistValidationResults(
  worktreePath: string,
  ledger: ValidationLedger,
  results: GateResult[],
  commitSha?: string,
): Promise<ValidationLedger> {
  const next: ValidationLedger = {
    ...ledger,
    updatedAt: new Date().toISOString(),
    commitSha: commitSha ?? ledger.commitSha ?? (await headSha(worktreePath)),
    viewports: { ...ledger.viewports },
  };

  for (const result of results) {
    if (result.gate === "behavior" && result.status !== "skipped") {
      next.behavior = result.status === "passed" ? "passed" : "failed";
    }
    for (const viewport of result.details?.viewports ?? []) {
      next.viewports[viewport.viewport] = {
        status: viewport.status,
        diffRatio: viewport.diffRatio,
        heightDeltaRatio: viewport.heightDeltaRatio,
      };
    }
  }

  await writeValidationLedger(worktreePath, next);
  return next;
}

const inputSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
  changeId: z.string(),
  taskId: z.string(),
  taskTitle: z.string(),
  taskDescription: z.string(),
  pageId: z.string().optional(),
  sectionId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseRef: z.string(),
  attempts: z.number().default(0),
  gateError: z.string().optional(),
  gateErrors: z.array(GateErrorSchema).default([]),
  failureSource: FailureSourceSchema.optional(),
  runtimeValidated: z.boolean().optional(),
  retryable: z.boolean().optional(),
});

const outputSchema = inputSchema.extend({
  attempts: z.number(),
  commitSha: z.string().optional(),
  runtimeValidated: z.boolean().optional(),
  retryable: z.boolean().optional(),
});

type Input = z.infer<typeof inputSchema>;
type Task = NonNullable<Awaited<ReturnType<typeof readTasksFile>>>["tasks"][number];

type RecordedFailure = {
  gateError: string;
  gateErrors: GateError[];
  failureSource: FailureSource;
};

function errorText(error: unknown): string {
  const value = error as { message?: string; stdout?: string; stderr?: string };
  return [value.message, value.stdout, value.stderr].filter(Boolean).join("\n");
}

async function recordFailure(
  input: Input,
  attempt: number,
  gate: string,
  command: string,
  error: unknown,
  source?: FailureSource,
): Promise<RecordedFailure> {
  const resolvedSource = source ?? (error instanceof EngineFailureError ? "engine" : undefined);
  const gateError = toGateError({ gate, command, error, attempt, source: resolvedSource });
  return recordGateError(input, attempt, gateError);
}

async function recordGateError(
  input: Input,
  attempt: number,
  gateError: GateError,
): Promise<RecordedFailure> {
  const recorded = GateErrorSchema.parse({
    ...gateError,
    attempt,
    recordedAt: gateError.recordedAt ?? new Date().toISOString(),
  });
  const history = await writeGateError(input.worktreePath, recorded);

  getTaskRunRepository().update(input.runId, {
    attempts: attempt,
    lastError: recorded.summary,
    failureSource: recorded.source,
    failureHistory: history,
  });

  return {
    gateError: recorded.summary,
    gateErrors: history,
    failureSource: recorded.source,
  };
}

async function recordStopFailure(
  input: Input,
  attempt: number,
  round: number,
  failure: RecordedFailure,
  commitSha?: string,
  diagnostics?: { agentResponse?: string; agentSessionId?: string },
): Promise<void> {
  if (failure.failureSource === "code") return;

  const latest = failure.gateErrors.at(-1);
  await writeStopFailureReport({
    source: failure.failureSource,
    runId: input.runId,
    taskId: input.taskId,
    attempt,
    round,
    gate: latest?.gate ?? "workflow",
    command: latest?.command,
    summary: latest?.summary ?? failure.gateError,
    worktreePath: input.worktreePath,
    branch: input.branch,
    commitSha,
    gateErrors: failure.gateErrors,
    stdout: latest?.stdout,
    stderr: latest?.stderr,
    artifacts: latest?.artifacts,
    agentResponse: diagnostics?.agentResponse,
    agentSessionId: diagnostics?.agentSessionId,
  });
}

function failureResult(
  input: Input,
  attempt: number,
  failure: RecordedFailure,
  commitSha?: string,
) {
  return {
    ...input,
    attempts: attempt,
    gateError: failure.gateError,
    gateErrors: failure.gateErrors,
    failureSource: failure.failureSource,
    ...(commitSha ? { commitSha } : {}),
  };
}

function buildPrompt(input: {
  inputData: Input;
  pageSpec: PageSpecV2;
  task: Task;
  taskPath: string;
  manifestPath?: string;
  attempt: number;
  round: number;
  previousResults?: GateResult[];
}): string {
  const { inputData, pageSpec, task, taskPath, manifestPath, attempt, round, previousResults } =
    input;
  const failureHistory =
    inputData.gateErrors.length > 0
      ? [
          `Previous attempts (${inputData.gateErrors.length} gate failures):`,
          ...inputData.gateErrors.map(
            (gateError, index) =>
              `${index + 1}. [${gateError.source}] ${gateError.gate}: ${gateError.summary}`,
          ),
        ]
      : [];
  const repair =
    round > 0 && previousResults
      ? [
          `This is repair round ${round} of attempt ${attempt}.`,
          "Read .workflow/gate-report.json for the full validation output.",
          "Fix every failed code gate before writing the handoff:",
          renderGateFailures(previousResults),
          "Fix only the listed failures. Do not rerun the full e2e suite or every visual viewport; the engine revalidates only failed viewports and runs the final confirmation itself.",
          "Run only the command of the failed gate listed above (once) plus npm run typecheck, then finish with npm run check:handoff.",
          task.agent === "remediation-engineer"
            ? "You may edit prototype/copy.json, page-spec.json, astro.config.* and, on Sanity projects, sanity.config.ts/sanity.cli.ts for audit findings; never edit engine, Mastra, scripts, agent, OpenSpec, package files, Playwright/TypeScript/ESLint configs or other prototype files."
            : "Do not modify engine, Mastra, scripts, agent, OpenSpec, config, package, prototype or page-spec files.",
        ]
      : [];
  const continuation =
    attempt > 1
      ? [
          `This is attempt ${attempt}. The worktree already contains the previous attempt.`,
          "Do not recreate the page or revalidate the entire execution from scratch.",
          "Start from the current files and focus only on the failures listed below. Re-run only the checks needed to prove the fix, then write the handoff.",
        ]
      : [];
  const reportPath = auditorReportPath(task.agent);
  const audit = reportPath
    ? [
        "You are a read-only auditor. Your only deliverable is the audit report; do not edit product, test, configuration or asset files.",
        `Write ${reportPath} before running any optional verification. Start from a minimal valid report with your current findings, then refine it only if you have steps left.`,
        `Before finishing, re-read ${reportPath} and confirm it is valid JSON matching the schema in your agent instructions. Writing the report is mandatory; a missing or invalid report fails the task contract. Findings never block the workflow and are fixed by the final remediation.`,
        "Budget your steps: inspect only the files needed for this audit. If you are running low on steps, stop inspecting and write or update the report immediately.",
        "The engine derives .workflow/handoff.json from your report; do not write the handoff.",
      ]
    : [
        "Finish edits and run the fast loop once before the handoff: npm run format, npm run typecheck and npm run check:code-quality. Run npm run check:lockfile when the task owns package.json or package-lock.json. Run npm run build once when the task touched layouts, pages, styles or scripts. The engine runs lint, lockfile, imports, ai-traces, links, motion, e2e and the visual comparison after the handoff, so do not repeat those commands. Do not infer that shell is unavailable from a denied echo, true or Get-ChildItem probe.",
        'Write .workflow/handoff.json with this exact shape: {"taskId":"<id>","status":"done","filesChanged":["<path>"],"verification":[{"command":"npm run check:code-quality","exitCode":0}],"deviations":[],"missingSpec":[]}. Every verification item must include an integer exitCode; only list commands you actually ran. Then run npm run check:handoff, fix any reported field error, and stop after it passes.',
        "If this task owns tests/project/visual/*.spec.ts, write a thin Playwright spec using waitForVisualStability from tests/utils/stability.ts. Reveal each [data-reveal] and [data-drift] target with scrollIntoView({ block: \"center\" }) and await its is-revealed/is-drifted class before scrolling to the next target; never assert a target after scrolling it out of the viewport. Do not add pixelmatch, pngjs, sharp or any screenshot dependency.",
        "If the visual gate fails, inspect test-results/visual/reference-*.png, actual-*.png and diff-*.png for the failing viewport, then fix the layout. Do not raise visualTolerance, create a custom visual spec, or add screenshot dependencies.",
        'If a required current-task input is missing, set status "blocked" and list it in missingSpec.',
        'Do not use status "blocked" for a failed code gate. Keep status "done" and let the engine validate and repair the code.',
        "missingSpec must list only gaps that block this task. Put gaps owned by later tasks (SEO assets, OG image, icons, 404, e2e, audits) in deviations.",
        "Copy prototype assets into owned product folders with read/write. Never import or reference prototype/ at runtime.",
      ];
  const implicitLandingPage =
    task.pageId === CANONICAL_INDEX_PAGE_ID &&
    pageSpec.project.siteType === "landing" &&
    pageSpec.content.pages.length === 0;
  const pageResolutionHint =
    implicitLandingPage && !isAuditorAgent(task.agent)
      ? 'The landing page is implicit: pageId "index" renders content.sections at "/". Do not report the empty content.pages as missingSpec; the visual gate resolves this page.'
      : "";
  const prototypeHint =
    task.agent === "astro-builder"
      ? "Raw prototype HTML/CSS/JS is read-only under prototype/. Inspect only the relevant [data-section] slice and its styles for structure, spacing, grid, responsive behavior, assets, data-reveal, data-drift, @keyframes, transitions and prefers-reduced-motion, then rewrite it in Astro + Tailwind + TypeScript. Never import or serve prototype CSS/JS. Visible copy comes only from src/static-data; use the synced assets in product asset folders. Prototype media is already synced into src/assets/<section>/ and src/assets/shared/ by the engine before this task starts; import those local files and never glob or reference prototype assets. Preserve every prototype animation with a reduced-motion and no-JavaScript fallback. You may edit src/styles/global.css to add @keyframes, animation utilities, base defaults and motion rules, but never change the generated @theme tokens, @font-face rules or top-level imports. Do not replace a prototype keyframe with a generic reveal. Every absolute external http(s) link opens in a new tab with rel=noopener noreferrer and an accessible hint."
      : "";
  const remediationHint =
    task.agent === "remediation-engineer"
      ? [
          "You are the final remediation engineer. Read every audit report copied into .workflow: architecture-report.json, seo-report.json, qa-report.json and cro-report.json.",
          "Fix every confirmed finding in priority order. Copy changes go to prototype/copy.json; page, route, metadata and SEO changes go to page-spec.json. Astro and Sanity config changes go to astro.config.mjs/astro.config.ts and, on Sanity projects, sanity.config.ts/sanity.cli.ts. After editing copy or page-spec, run npm run content:materialize:force to regenerate src/static-data, src/config/site.ts, src/static-data/pages.ts, fonts and theme tokens. Never edit those generated outputs directly.",
          "Keep the generated @theme tokens, @font-face rules and top-level imports in src/styles/global.css unchanged; only add keyframes, animation utilities, base defaults and motion rules.",
          "Add or update the regression test that would have caught each fixed finding. Update visual baselines only for intentional UI changes.",
          "If no finding requires a change, finish without producing a pull request and report that in the handoff.",
        ].join("\n")
      : "";

  const packageHint =
    task.agent === "sanity-integrator"
      ? "Do not run git. Edit package.json and astro.config.mjs only when the task owns them, and only to add @sanity/client and @sanity/astro for the declared integration."
      : task.agent === "remediation-engineer"
        ? "Do not run git. Fix only audit findings. You may edit prototype/copy.json, page-spec.json, astro.config.* and, on Sanity projects, sanity.config.ts/sanity.cli.ts, and run the content materializer; never edit engine, Mastra, scripts, OpenSpec, package files, Playwright/TypeScript/ESLint configs, other prototype files or generated outputs directly."
        : "Do not run git. Do not edit package files, configs, prototype, page-spec, engine, Mastra, OpenSpec or scripts.";

  return [
    `Read ${taskPath}${manifestPath ? ` and use the section slice it carries from ${manifestPath}` : ""} before editing. Read the full manifest only when you need another section.`,
    `You are ${task.agent}. Implement task ${task.id}: ${task.title}.`,
    "Edit only files.owned. Read-only files are context.",
    packageHint,
    "The engine owns dependency installation. Never run npm install or npm ci inside this worktree; if a tool is missing, report it in the handoff so the engine repairs the tree.",
    ...audit,
    pageResolutionHint,
    prototypeHint,
    remediationHint,
    ...continuation,
    ...failureHistory,
    ...repair,
    existsSync(join(inputData.worktreePath, ".workflow", "gate-errors.json"))
      ? "A previous gate failed. Read .workflow/gate-errors.json and .workflow/gate-report.json, then fix the cause first."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export const implementAndGateStep = createStep({
  id: "implement-and-gate",
  inputSchema,
  outputSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    const attempt = inputData.attempts + 1;
    if (attempt === 1) {
      console.warn(`🚀 [implement-and-gate] Attempt 1 for ${inputData.taskId}`);
    } else {
      const previousFailures =
        [...new Set(inputData.gateErrors.map((gateError) => gateError.gate))].join(", ") ||
        "the previous attempt";
      console.warn(
        `🔁 [implement-and-gate] Focused retry attempt ${attempt} for ${inputData.taskId}`,
      );
      console.warn(`   Previous failures: ${previousFailures}`);
    }

    const normalized = normalizePageSpec(inputData.pageSpec);
    if (!normalized.success) {
      const message = normalized.errors
        .map((error) => `[${error.path}] ${error.message}`)
        .join("\n");
      const failure = await recordFailure(
        inputData,
        attempt,
        "page-spec",
        "normalizePageSpec",
        message,
      );
      await recordStopFailure(inputData, attempt, 0, failure);
      return failureResult(inputData, attempt, failure);
    }

    const changeDir = join(process.cwd(), "openspec", "changes", inputData.changeId);
    const tasks = await readTasksFile(changeDir);
    const task = tasks.tasks.find((candidate) => candidate.id === inputData.taskId);
    if (!task) {
      const failure = await recordFailure(
        inputData,
        attempt,
        "tasks",
        "readTasksFile",
        `Task ${inputData.taskId} not found in ${changeDir}.`,
      );
      await recordStopFailure(inputData, attempt, 0, failure);
      return failureResult(inputData, attempt, failure);
    }

    await ensureAgentWorkspace(process.cwd(), inputData.worktreePath, task.skills);
    await copyDesignArtifacts(process.cwd(), inputData.worktreePath);

    const manifestPath =
      normalized.data.designReference.type === "prototype"
        ? selectDesignManifestPath(
            inputData.worktreePath,
            task.pageId ?? inputData.pageId ?? CANONICAL_INDEX_PAGE_ID,
          )
        : undefined;
    const taskPath = await writeTaskBrief(inputData.worktreePath, {
      runId: inputData.runId,
      task,
      pageSpec: normalized.data,
      designManifestPath: manifestPath,
    });

    const agentKey = `${inputData.runId}:${task.id}:${task.agent}:${inputData.worktreePath}`;
    let agent: AcpAgent;

    try {
      const startup = await runAgentStartupWithRetry({
        acquire: () =>
          agentPool.get(agentKey, {
            agentId: task.agent,
            cwd: inputData.worktreePath,
          }),
        release: () => agentPool.dispose(agentKey),
        prepare: (candidate) => selectAgentMode(candidate, task.agent),
        agentId: task.agent,
        onRetry: (failure) => {
          const detail = errorText(failure.error).split("\n")[0] ?? "unknown startup error";
          console.warn(
            `🔁 [implement-and-gate] ACP startup failed (${failure.attempt}/${failure.attempts}) for ${inputData.taskId}: ${detail}. Retrying with a fresh connection.`,
          );
        },
      });
      agent = startup.value;
    } catch (error) {
      const startupError = error instanceof AgentStartupError ? error : undefined;

      if (startupError?.retryable && attempt < 2) {
        console.warn(
          `🔁 [implement-and-gate] ACP startup retries exhausted for ${inputData.taskId}; retrying the task with a fresh connection.`,
        );
        return {
          ...failureResult(inputData, attempt, {
            gateError: startupError.message,
            gateErrors: inputData.gateErrors,
            failureSource: "engine",
          }),
          retryable: true,
        };
      }

      const failure = await recordFailure(
        inputData,
        attempt,
        "agent-startup",
        "selectAgentMode",
        error,
        "engine",
      );
      await recordStopFailure(inputData, attempt, 0, failure);
      return {
        ...failureResult(inputData, attempt, failure),
        retryable: startupError?.retryable ?? false,
      };
    }

    let commitSha: string | undefined;
    let previousResults: GateResult[] | undefined;

    try {
      for (let round = 0; ; round++) {
        if (round > 0) {
          const repairLimit =
            previousResults && isVisualOnlyFailure(previousResults)
              ? MAX_VISUAL_REPAIR_ROUNDS
              : MAX_REPAIR_ROUNDS;
          console.warn(
            `🔧 [implement-and-gate] Starting repair round ${round}/${repairLimit} for ${inputData.taskId} (attempt ${attempt})`,
          );
          console.warn(
            `   Targets: ${previousResults ? failedTargets(previousResults) : "the previous failure"}`,
          );
        }

        const roundHead = await getHeadSha(inputData.worktreePath);
        const prompt = buildPrompt({
          inputData,
          pageSpec: normalized.data,
          task,
          taskPath,
          manifestPath,
          attempt,
          round,
          previousResults,
        });

        let maxStepReached = false;
        let agentResponse = "";
        try {
          const response = await runAgentGenerationWithTimeout(
            (signal) =>
              agent.generate(prompt, { abortSignal: signal } as unknown as Parameters<
                AcpAgent["generate"]
              >[1]),
            { agentId: task.agent },
          );
          agentResponse = agentResponseText(response);
          maxStepReached = isStepLimitReached(agentResponseForDetection(response));
        } catch (error) {
          if (error instanceof AgentGenerationTimeoutError) {
            await agentPool.dispose(agentKey);
            const failure = await recordFailure(
              inputData,
              attempt,
              "agent-timeout",
              "agent.generate",
              error,
              "engine",
            );
            await recordStopFailure(inputData, attempt, round, failure, commitSha);
            return { ...failureResult(inputData, attempt, failure, commitSha), retryable: true };
          }

          const stepLimitReached = isStepLimitReached(errorText(error));
          const failure = await recordFailure(
            inputData,
            attempt,
            stepLimitReached ? "agent-step-limit" : "agent",
            task.agent,
            error,
            stepLimitReached ? "engine" : undefined,
          );
          await recordStopFailure(inputData, attempt, round, failure, commitSha);
          return failureResult(inputData, attempt, failure, commitSha);
        }

        const diagnostics = {
          agentResponse: agentResponseExcerpt(agentResponse),
          agentSessionId: agent.connection.sessionId ?? undefined,
        };

        if (isAuditorAgent(task.agent)) {
          const auditor = await writeAuditorHandoff(inputData.worktreePath, task);
          if (!auditor.success) {
            const reportPath = auditorReportPath(task.agent) ?? "the audit report";
            const failure = maxStepReached
              ? await recordFailure(
                  inputData,
                  attempt,
                  "agent-step-limit",
                  "agent.generate",
                  new Error(
                    `The agent reached its maximum step limit before producing a valid ${reportPath}: ${auditor.error}. Increase the step budget or make the report the agent's final action.\n\nFinal agent response:\n${agentResponseExcerpt(agentResponse)}`,
                  ),
                  "engine",
                )
              : await recordFailure(
                  inputData,
                  attempt,
                  "handoff",
                  "audit-report",
                  auditor.error,
                  "workflow",
                );
            await recordStopFailure(
              inputData,
              attempt,
              round,
              failure,
              commitSha,
              maxStepReached ? diagnostics : undefined,
            );
            return failureResult(inputData, attempt, failure, commitSha);
          }

          if (task.reportOnly) {
            getTaskRunRepository().update(inputData.runId, {
              attempts: attempt,
              lastError: null,
              failureSource: null,
              failureHistory: null,
            });
            console.warn(
              `✅ [implement-and-gate] Task ${inputData.taskId} is report-only; audit report written; skipping commit and gates.`,
            );
            return {
              ...inputData,
              attempts: attempt,
              commitSha: undefined,
              gateError: undefined,
              gateErrors: inputData.gateErrors,
              failureSource: undefined,
              runtimeValidated: false,
              retryable: undefined,
            };
          }
        }

        const handoff = await readHandoffWithGrace(inputData.worktreePath);
        if (!handoff.success) {
          const failure = maxStepReached
            ? await recordFailure(
                inputData,
                attempt,
                "agent-step-limit",
                "agent.generate",
                new Error(
                  `The agent reached its maximum step limit before completing the handoff.\n\nFinal agent response:\n${agentResponseExcerpt(agentResponse)}`,
                ),
                "engine",
              )
            : await recordFailure(
                inputData,
                attempt,
                "handoff",
                "readHandoff",
                handoff.error,
                "workflow",
              );
          await recordStopFailure(
            inputData,
            attempt,
            round,
            failure,
            commitSha,
            maxStepReached ? diagnostics : undefined,
          );
          return failureResult(inputData, attempt, failure, commitSha);
        }

        if (maxStepReached) {
          console.warn(
            `⚠️ [implement-and-gate] The agent reached its step limit after writing a handoff; continuing with the handoff and engine gates.`,
          );
        }

        const partition = partitionMissingSpec(task, handoff.data.missingSpec, normalized.data);
        const result = {
          ...handoff.data,
          missingSpec: partition.blockers,
          deviations: [
            ...handoff.data.deviations,
            ...partition.deferred.map((item) => `Deferred to a later task: ${item}`),
          ],
        };
        if (result.missingSpec.length > 0) {
          try {
            const preserved = await commitAttemptChanges(
              inputData.worktreePath,
              roundHead,
              `chore(${inputData.taskId}): preserve attempt ${attempt} before spec fix`,
              result.filesChanged,
              { allowedProtected: task.files.owned },
            );
            commitSha = preserved.head;
            if (preserved.protectedFiles.length > 0) {
              await revertAttemptChanges(inputData.worktreePath, roundHead);
              commitSha = undefined;
            }
            if (commitSha) {
              await publishAttempt(inputData.worktreePath, inputData.branch, attempt);
            }
          } catch (error) {
            console.warn(`⚠️ [implement-and-gate] Could not preserve attempt: ${errorText(error)}`);
          }

          const message = [
            `Handoff status: ${result.status}`,
            `Missing spec: ${result.missingSpec.join("; ")}`,
            result.deviations.length > 0 ? `Deviations: ${result.deviations.join("; ")}` : "",
          ]
            .filter(Boolean)
            .join("\n");
          const failure = await recordFailure(
            inputData,
            attempt,
            "handoff",
            "handoff.json",
            message,
            "engine",
          );
          await recordStopFailure(inputData, attempt, round, failure, commitSha);
          return failureResult(inputData, attempt, failure, commitSha);
        }

        if (result.status !== "done" || (result.filesChanged.length === 0 && !task.allowEmpty)) {
          const message = [
            `Handoff status: ${result.status}`,
            result.deviations.length > 0 ? `Deviations: ${result.deviations.join("; ")}` : "",
          ]
            .filter(Boolean)
            .join("\n");
          const source = handoffFailureSource(previousResults);
          const failure = await recordFailure(
            inputData,
            attempt,
            "handoff",
            "handoff.json",
            message || "The agent reported no changed files.",
            source,
          );
          if (source !== "code") {
            await recordStopFailure(inputData, attempt, round, failure, commitSha);
          }
          return failureResult(inputData, attempt, failure, commitSha);
        }

        try {
          const fixes = await applySafeAiTraceFixes(inputData.worktreePath);
          if (fixes.changed.length > 0) {
            console.warn(
              `🧹 [implement-and-gate] Removed safe AI traces from ${fixes.changed.join(", ")}`,
            );
          }
        } catch (error) {
          const failure = await recordFailure(
            inputData,
            attempt,
            "ai-trace",
            "applySafeAiTraceFixes",
            error,
            "engine",
          );
          await recordStopFailure(inputData, attempt, round, failure, commitSha);
          return failureResult(inputData, attempt, failure, commitSha);
        }

        const canCompleteEmpty = task.allowEmpty && result.filesChanged.length === 0;

        if (!canCompleteEmpty) {
          try {
            const attemptChanges = await commitAttemptChanges(
              inputData.worktreePath,
              roundHead,
              round === 0
                ? `feat(${inputData.taskId}): attempt ${attempt}`
                : `fix(${inputData.taskId}): attempt ${attempt} repair ${round}`,
              result.filesChanged,
              { allowedProtected: task.files.owned },
            );
            commitSha = attemptChanges.head;

            if (attemptChanges.protectedFiles.length > 0) {
              await revertAttemptChanges(inputData.worktreePath, roundHead);
              const summary = `Protected files changed: ${attemptChanges.protectedFiles.join(", ")}`;
              const failure = await recordFailure(
                inputData,
                attempt,
                "protected-paths",
                "git diff",
                summary,
                "engine",
              );
              await recordStopFailure(inputData, attempt, round, failure);
              return failureResult(inputData, attempt, failure);
            }

            await publishAttempt(inputData.worktreePath, inputData.branch, attempt);
          } catch (error) {
            const message = errorText(error);
            const noChanges = /produced no file changes|nothing to commit|listed no files/i.test(
              message,
            );
            const failure = await recordFailure(
              inputData,
              attempt,
              "commit",
              "git commit",
              error,
              noChanges && round > 0 ? "code" : noChanges ? "workflow" : "engine",
            );
            if (failure.failureSource !== "code") {
              await recordStopFailure(inputData, attempt, round, failure, commitSha);
              return failureResult(inputData, attempt, failure, commitSha);
            }
            if (round >= MAX_REPAIR_ROUNDS) {
              return failureResult(inputData, attempt, failure, commitSha);
            }
            previousResults = [
              {
                gate: "commit",
                command: "git commit",
                status: "failed",
                summary: message,
                source: "code",
              },
            ];
            continue;
          }
        }

        const staticResults = await runStaticGates(inputData.worktreePath, normalized.data, {
          taskId: task.id,
          sectionId: task.sectionId,
        });
        const runtimeValidated = failedGateResults(staticResults).length === 0;
        const unchanged = result.filesChanged.length === 0;
        if (unchanged && runtimeValidated) {
          console.warn(
            "⏭️  [implement-and-gate] The attempt changed no files; skipping the runtime gates.",
          );
        }
        const ledgerBefore = await readValidationLedger(inputData.worktreePath);
        const failed = failedViewports(ledgerBefore);
        const selectedViewports = failed.length > 0 ? failed : undefined;
        const skipBehavior = ledgerBefore.behavior === "passed" && (round > 0 || attempt > 1);
        const skipVisual = failed.length === 0 && passedViewports(ledgerBefore).length > 0;
        const runtimeResults = runtimeValidated
          ? await runRuntimeGates({
              worktreePath: inputData.worktreePath,
              pageSpec: normalized.data,
              pageId: inputData.pageId,
              sectionId: inputData.sectionId,
              viewports: selectedViewports,
              skipBehavior: unchanged || skipBehavior,
              skipVisual: unchanged || skipVisual,
            })
          : [];
        let ledgerAfterRuntime = ledgerBefore;
        if (runtimeValidated) {
          ledgerAfterRuntime = await persistValidationResults(
            inputData.worktreePath,
            ledgerBefore,
            runtimeResults,
            commitSha,
          );
        }
        const results = [...staticResults, ...runtimeResults];
        if (runtimeValidated) {
          logVisualOutcome(runtimeResults, attempt, round);
        }

        await writeGateReport(inputData.worktreePath, {
          attempt,
          round,
          createdAt: new Date().toISOString(),
          results,
        });

        const failure = gateFailure(results);
        if (!failure) {
          const skippedViewports = skipVisual
            ? passedViewports(ledgerBefore)
            : selectedViewports
              ? passedViewports(ledgerBefore).filter(
                  (viewport) => !selectedViewports.includes(viewport),
                )
              : [];
          const changedFiles = await changedFilesSince(
            inputData.worktreePath,
            ledgerBefore.commitSha,
          );
          const needsConfirmation = requiresGlobalConfirmation(changedFiles, inputData.sectionId);
          const confirmViewports = needsConfirmation ? skippedViewports : [];
          const confirmBehavior =
            needsConfirmation && skipBehavior && ledgerBefore.behavior === "passed";

          if (confirmViewports.length > 0 || confirmBehavior) {
            const confirmation = await runRuntimeGates({
              worktreePath: inputData.worktreePath,
              pageSpec: normalized.data,
              pageId: inputData.pageId,
              sectionId: inputData.sectionId,
              viewports: confirmViewports.length > 0 ? confirmViewports : undefined,
              skipBehavior: !confirmBehavior,
              skipVisual: confirmViewports.length === 0,
            });
            await writeGateReport(inputData.worktreePath, {
              attempt,
              round,
              createdAt: new Date().toISOString(),
              results: [...results, ...confirmation],
            });
            await persistValidationResults(
              inputData.worktreePath,
              ledgerAfterRuntime,
              confirmation,
              commitSha,
            );
            logVisualOutcome(confirmation, attempt, round, "confirmation");
            const confirmationFailure = gateFailure(confirmation);
            if (confirmationFailure) {
              const recorded = await recordGateError(
                inputData,
                attempt,
                toGateError({
                  gate: confirmationFailure.gate,
                  command: confirmationFailure.command,
                  summary: confirmationFailure.summary,
                  source: confirmationFailure.source,
                  attempt,
                }),
              );
              return {
                ...failureResult(inputData, attempt, recorded, commitSha),
                runtimeValidated: true,
                retryable: true,
              };
            }
          }

          getTaskRunRepository().update(inputData.runId, {
            attempts: attempt,
            ...(commitSha ? { commitSha } : {}),
            lastError: null,
            failureSource: null,
            failureHistory: null,
          });

          return {
            ...inputData,
            attempts: attempt,
            commitSha,
            gateError: undefined,
            gateErrors: inputData.gateErrors,
            failureSource: undefined,
            runtimeValidated,
            retryable: undefined,
          };
        }

        const recorded = await recordGateError(
          inputData,
          attempt,
          toGateError({
            gate: failure.gate,
            command: failure.command,
            summary: failure.summary,
            source: failure.source,
            attempt,
          }),
        );

        if (failure.source !== "code") {
          await recordStopFailure(inputData, attempt, round, recorded, commitSha);
          return failureResult(inputData, attempt, recorded, commitSha);
        }

        const visualOnly = isVisualOnlyFailure(results);
        const repairLimit = visualOnly ? MAX_VISUAL_REPAIR_ROUNDS : MAX_REPAIR_ROUNDS;
        if (round >= repairLimit) {
          console.warn(
            `⛔ [implement-and-gate] Repair limit reached (${repairLimit}) for ${inputData.taskId}; opening a focused retry.`,
          );
          return {
            ...failureResult(inputData, attempt, recorded, commitSha),
            runtimeValidated,
            retryable: true,
          };
        }

        previousResults = results;
      }

      throw new Error("The repair loop ended without a validated result.");
    } finally {
      await agentPool.dispose(agentKey);
    }
  },
});

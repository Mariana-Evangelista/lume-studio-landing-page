import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { FailureSourceSchema, type FailureSource } from "../../../engine/failures/failure";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";
import { getTaskRunRepository } from "../../../engine/registry";
import { GateErrorSchema, type GateError, type PageSpec } from "../../../engine/schemas";
import { selectAgentMode, WorkflowAgentPool } from "../../acp/agent";
import {
  copyDesignArtifacts,
  ensureAgentWorkspace,
  readHandoff,
  readTasksFile,
  writeGateError,
  writeTaskBrief,
} from "../tasks";
import { commitAttemptChanges, getHeadSha, revertAttemptChanges } from "./attempt-changes";
import { runBehaviorGate } from "./behavior-gate";
import { scanCode, scanSeo, toGateError } from "./gate-utils";
import { runVisualGate } from "./visual-gate";
import { resolveDesignManifestPath } from "./visual-gate-plan";

const execFileAsync = promisify(execFile);
const agentPool = new WorkflowAgentPool();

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
});

const outputSchema = inputSchema.extend({
  attempts: z.number(),
  commitSha: z.string().optional(),
});

type Input = z.infer<typeof inputSchema>;

type RecordedFailure = {
  gateError: string;
  gateErrors: GateError[];
  failureSource: FailureSource;
};

async function run(command: string, args: string[], cwd: string): Promise<void> {
  await execFileAsync(command, args, {
    cwd,
    shell: true,
    timeout: 300_000,
    maxBuffer: 20 * 1024 * 1024,
  });
}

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
  const gateError = toGateError({ gate, command, error, attempt, source });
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

export const implementAndGateStep = createStep({
  id: "implement-and-gate",
  inputSchema,
  outputSchema,
  retries: 0,
  execute: async ({ inputData }) => {
    const attempt = inputData.attempts + 1;
    console.warn(`🤖 [implement-and-gate] Attempt ${attempt} for ${inputData.taskId}`);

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
      return failureResult(inputData, attempt, failure);
    }

    await ensureAgentWorkspace(process.cwd(), inputData.worktreePath);
    await copyDesignArtifacts(process.cwd(), inputData.worktreePath);

    const manifestPath = resolveDesignManifestPath(
      inputData.worktreePath,
      task.pageId ?? inputData.pageId,
    );
    const taskPath = await writeTaskBrief(inputData.worktreePath, {
      runId: inputData.runId,
      task,
      pageSpec: normalized.data,
      designManifestPath: manifestPath,
    });

    const agentKey = `${inputData.runId}:${task.id}:${task.agent}:${inputData.worktreePath}`;
    const agent = agentPool.get(agentKey, {
      agentId: task.agent,
      cwd: inputData.worktreePath,
    });

    try {
      await selectAgentMode(agent, task.agent);
    } catch (error) {
      console.warn(`⚠️ [implement-and-gate] session/set_mode unavailable: ${errorText(error)}`);
    }

    const headBefore = await getHeadSha(inputData.worktreePath);
    try {
      const designHint = manifestPath ? ` and ${manifestPath}` : "";
      const failureHistory =
        inputData.gateErrors.length > 0
          ? [
              `Previous failures (${inputData.gateErrors.length}):`,
              ...inputData.gateErrors.map(
                (gateError, index) =>
                  `${index + 1}. [${gateError.source}] ${gateError.gate}: ${gateError.summary}`,
              ),
            ]
          : [];
      const prompt = [
        `Read ${taskPath}${designHint} before editing.`,
        `You are ${task.agent}. Implement task ${task.id}: ${task.title}.`,
        "Edit only files.owned. Read-only files are context.",
        "Do not run git. Do not edit package files, configs, prototype, page-spec, engine, Mastra, OpenSpec or scripts.",
        "The worktree is already bootstrapped. Install existing dependencies with npm ci if a tool is missing, but never edit package files or add libraries.",
        "Write .workflow/handoff.json with status, filesChanged, verification, deviations and missingSpec as soon as the implementation is complete, before any optional cleanup.",
        'If blocked or a required copy key/token is missing, set status "blocked" and explain in missingSpec.',
        ...failureHistory,
        existsSync(join(inputData.worktreePath, ".workflow", "gate-errors.json"))
          ? "A previous gate failed. Read .workflow/gate-errors.json for every attempt and .workflow/gate-error.json for the latest failure, then fix the cause first."
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      try {
        await agent.generate(prompt);
      } catch (error) {
        const failure = await recordFailure(inputData, attempt, "agent", task.agent, error);
        return failureResult(inputData, attempt, failure);
      }

      const handoff = await readHandoff(inputData.worktreePath);
      if (!handoff.success) {
        await revertAttemptChanges(inputData.worktreePath, headBefore);
        const failure = await recordFailure(
          inputData,
          attempt,
          "handoff",
          "readHandoff",
          handoff.error,
        );
        return failureResult(inputData, attempt, failure);
      }

      const result = handoff.data;
      if (result.missingSpec.length > 0) {
        let commitSha: string | undefined;
        try {
          const preserved = await commitAttemptChanges(
            inputData.worktreePath,
            headBefore,
            `chore(${inputData.taskId}): preserve attempt ${attempt} before spec fix`,
            result.filesChanged,
          );
          commitSha = preserved.head;
          if (preserved.protectedFiles.length > 0) {
            await revertAttemptChanges(inputData.worktreePath, headBefore);
            commitSha = undefined;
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
        return failureResult(inputData, attempt, failure, commitSha);
      }

      if (result.status !== "done" || result.filesChanged.length === 0) {
        await revertAttemptChanges(inputData.worktreePath, headBefore);
        const message = [
          `Handoff status: ${result.status}`,
          result.deviations.length > 0 ? `Deviations: ${result.deviations.join("; ")}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        const failure = await recordFailure(
          inputData,
          attempt,
          "handoff",
          "handoff.json",
          message || "The agent reported no changed files.",
        );
        return failureResult(inputData, attempt, failure);
      }

      let commitSha: string | undefined;
      try {
        const attemptChanges = await commitAttemptChanges(
          inputData.worktreePath,
          headBefore,
          `feat(${inputData.taskId}): attempt ${attempt}`,
          result.filesChanged,
        );
        commitSha = attemptChanges.head;

        if (attemptChanges.protectedFiles.length > 0) {
          await revertAttemptChanges(inputData.worktreePath, headBefore);
          throw new Error(`Protected files changed: ${attemptChanges.protectedFiles.join(", ")}`);
        }

        await run("npm", ["run", "lint"], inputData.worktreePath);
        await run("npm", ["run", "typecheck"], inputData.worktreePath);
        await run("npm", ["run", "build"], inputData.worktreePath);

        const codeViolations = await scanCode(
          inputData.worktreePath,
          normalized.data.libraries.allowed,
        );
        if (codeViolations.length > 0) {
          throw new Error(`Code quality gate failed: ${JSON.stringify(codeViolations)}`);
        }

        const seoViolations = await scanSeo(
          inputData.worktreePath,
          normalized.data as unknown as PageSpec,
        );
        if (seoViolations.length > 0) {
          throw new Error(`SEO gate failed: ${JSON.stringify(seoViolations)}`);
        }
      } catch (error) {
        const failure = await recordFailure(
          inputData,
          attempt,
          "implement",
          "lint/typecheck/build/scans",
          error,
        );
        return failureResult(inputData, attempt, failure, commitSha);
      }

      const behavior = await runBehaviorGate(inputData.worktreePath);
      if (!behavior.ok) {
        const failure = await recordGateError(
          inputData,
          attempt,
          behavior.gateError ??
            toGateError({
              gate: "behavior",
              command: behavior.command,
              summary: behavior.summary,
              attempt,
            }),
        );
        return failureResult(inputData, attempt, failure, commitSha);
      }

      const visual = await runVisualGate({
        worktreePath: inputData.worktreePath,
        pageSpec: normalized.data,
        pageId: inputData.pageId,
        sectionId: inputData.sectionId,
      });
      if (!visual.ok) {
        const failure = await recordGateError(
          inputData,
          attempt,
          visual.gateError ??
            toGateError({
              gate: "visual",
              command: "prototype-section-compare",
              summary: visual.summary,
              attempt,
            }),
        );
        return failureResult(inputData, attempt, failure, commitSha);
      }

      for (const warning of visual.warnings) {
        console.warn(`⚠️ [implement-and-gate] ${warning}`);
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
      };
    } finally {
      await agentPool.dispose(agentKey);
    }
  },
});

import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { FailureSourceSchema } from "../../../engine/failures/failure";
import { GateErrorSchema } from "../../../engine/schemas";
import { normalizeBranchName } from "../../../engine/git/base-ref";
import { readHandoff } from "../tasks";

const execFileAsync = promisify(execFile);

type PullRequestBodyInput = {
  taskId: string;
  taskTitle: string;
  taskDescription: string;
  changeId: string;
  pageId?: string;
  sectionId: string;
  branch: string;
  baseRef: string;
  worktreePath: string;
};

async function changedFiles(worktreePath: string, baseRef: string): Promise<string[]> {
  try {
    const { stdout } = await execFileAsync("git", ["diff", "--name-status", `${baseRef}..HEAD`], {
      cwd: worktreePath,
    });
    return stdout.trim().split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function markdownList(items: readonly string[], empty: string): string {
  return items.length > 0 ? items.map((item) => `- ${item}`).join("\n") : `- ${empty}`;
}

async function buildPullRequestBody(input: PullRequestBodyInput): Promise<string> {
  const handoff = await readHandoff(input.worktreePath);
  const handoffData = handoff.success ? handoff.data : undefined;
  const files = await changedFiles(input.worktreePath, input.baseRef);
  const verification = handoffData?.verification ?? [];
  const deviations = handoffData?.deviations ?? [];
  const missingSpec = handoffData?.missingSpec ?? [];

  const sections = [
    "## Summary",
    input.taskDescription || input.taskTitle || `Implement ${input.taskId}.`,
    "## Implementation",
    markdownList(
      [
        `Task: \`${input.taskId}\`${input.taskTitle ? ` (${input.taskTitle})` : ""}`,
        `Change: \`${input.changeId}\``,
        `Section: \`${input.sectionId}\`${input.pageId ? ` on page \`${input.pageId}\`` : ""}`,
        `Branch: \`${input.branch}\` targeting \`${normalizeBranchName(input.baseRef)}\``,
      ],
      "No implementation details reported.",
    ),
    "## Files",
    files.length > 0
      ? ["```text", ...files, "```"].join("\n")
      : markdownList(handoffData?.filesChanged ?? [], "No changed files detected."),
    "## Verification",
    markdownList(
      verification.map((item) => `\`${item.command}\` — exit ${item.exitCode}`),
      "No verification commands reported.",
    ),
  ];

  if (deviations.length > 0) {
    sections.push("## Deviations", markdownList(deviations, "None."));
  }

  if (missingSpec.length > 0) {
    sections.push("## Missing spec", markdownList(missingSpec, "None."));
  }

  return sections.join("\n\n");
}

export const initLoopStep = createStep({
  id: "init-loop",
  inputSchema: z.object({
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
  }),
  outputSchema: z.object({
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
    attempts: z.number(),
    gateError: z.string().optional(),
    gateErrors: z.array(GateErrorSchema),
    failureSource: FailureSourceSchema.optional(),
  }),
  execute: async ({ inputData }) => ({
    ...inputData,
    attempts: 0,
    gateError: undefined,
    gateErrors: [],
    failureSource: undefined,
  }),
});

export const FinalGateSchema = z.object({
  runId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseBranch: z.string(),
  pageId: z.string().optional(),
  sectionId: z.string(),
  title: z.string(),
  body: z.string(),
  pageSpec: z.any(),
  gateError: z.string().optional(),
  gateErrors: z.array(GateErrorSchema).default([]),
  failureSource: FailureSourceSchema.optional(),
  runtimeValidated: z.boolean().optional(),
  retryable: z.boolean().optional(),
  changeId: z.string(),
  taskId: z.string(),
  // Default keeps runs suspended by older builds resumable.
  attempts: z.number().default(0),
  commitSha: z.string().optional(),
});

export const FinalCheckInputSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
  changeId: z.string(),
  taskId: z.string(),
  taskTitle: z.string().default(""),
  taskDescription: z.string().default(""),
  pageId: z.string().optional(),
  sectionId: z.string(),
  worktreePath: z.string(),
  branch: z.string(),
  baseRef: z.string(),
  // Default keeps runs suspended by older builds resumable.
  attempts: z.number().default(0),
  gateError: z.string().optional(),
  gateErrors: z.array(GateErrorSchema).default([]),
  failureSource: FailureSourceSchema.optional(),
  runtimeValidated: z.boolean().optional(),
  retryable: z.boolean().optional(),
  commitSha: z.string().optional(),
});

export const finalCheckStep = createStep({
  id: "final-check",
  inputSchema: FinalCheckInputSchema,
  outputSchema: FinalGateSchema,
  execute: async ({ inputData }) => {
    const title = `feat(${inputData.projectId}): ${inputData.taskId}`;
    const body = await buildPullRequestBody({
      taskId: inputData.taskId,
      taskTitle: inputData.taskTitle,
      taskDescription: inputData.taskDescription,
      changeId: inputData.changeId,
      pageId: inputData.pageId,
      sectionId: inputData.sectionId,
      branch: inputData.branch,
      baseRef: inputData.baseRef,
      worktreePath: inputData.worktreePath,
    });

    if (inputData.gateError) {
      console.warn(
        inputData.failureSource === "engine"
          ? inputData.retryable
            ? "🔁 [final-check] Transient agent startup failure detected. The worktree is preserved; retry the run after the OpenCode ACP service is available."
            : "🛠️ [final-check] Engine failure detected. This run needs a template or environment fix, not another code attempt."
          : inputData.failureSource === "workflow"
            ? "🚨 [final-check] Workflow contract failed after the last attempt. The run will be marked as failed and no PR will be created."
            : "🚨 [final-check] Gates failed after the last attempt. The PR will be flagged and the run marked as failed.",
      );
    }

    return {
      runId: inputData.runId,
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: normalizeBranchName(inputData.baseRef),
      title,
      body,
      pageSpec: inputData.pageSpec,
      gateError: inputData.gateError,
      gateErrors: inputData.gateErrors,
      failureSource: inputData.failureSource,
      runtimeValidated: inputData.runtimeValidated,
      retryable: inputData.retryable,
      pageId: inputData.pageId,
      sectionId: inputData.sectionId,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      attempts: inputData.attempts,
      commitSha: inputData.commitSha,
    };
  },
});

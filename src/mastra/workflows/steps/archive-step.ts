import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { getTaskRunRepository } from "../../../engine/registry";

const execFileAsync = promisify(execFile);

export const archiveStep = createStep({
  id: "archive-openspec",

  inputSchema: z.object({
    runId: z.string(),
    status: z.enum(["merged", "not-merged"]),
    commitSha: z.string().optional(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
  execute: async ({ inputData }) => {
  
    if (inputData.status !== "merged") {
      return {
        runId: inputData.runId,
        status: "not-merged" as const,
        commitSha: inputData.commitSha,
      };
    }

    const repo = getTaskRunRepository();
    const run = repo.findById(inputData.runId);
    if (!run) {
      throw new Error(`TaskRun not found: ${inputData.runId}`);
    }

    await execFileAsync("openspec", ["archive", run.changeId], {
      cwd: run.worktreePath,
    });

    repo.updateStatus(inputData.runId, "completed", {
      commitSha: inputData.commitSha,
    });

    return {
      runId: inputData.runId,
      status: "completed" as const,
      commitSha: inputData.commitSha,
    };
  },
});
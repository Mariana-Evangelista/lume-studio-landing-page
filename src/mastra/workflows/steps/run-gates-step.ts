import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export const runGatesStep = createStep({
  id: "run-gates",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    commitSha: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseBranch: z.string(),
    title: z.string(),
    body: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    commitSha: z.string(),
  }),
  retries: 0,
  execute: async ({ inputData }) => {

     const runCommand = async (cmd: string) => {
      try {
        await execFileAsync("npm", ["run", cmd], { cwd: inputData.worktreePath, shell: true });
      } catch (err) {
        const error = err as { stdout?: string; stderr?: string; message: string };
        throw new Error(
          `Gate "${cmd}" failed.\nSTDOUT: ${error.stdout}\nSTDERR: ${error.stderr}\n${error.message}`,
          { cause: err }
        );
      }
    };

    await runCommand("lint");
    await runCommand("typecheck");
    await runCommand("build");

    const pageSpec = inputData.pageSpec as { project?: { name?: string } };
    const projectName = pageSpec?.project?.name ?? inputData.projectId;

    return {
      runId: inputData.runId,
      worktreePath: inputData.worktreePath,
      branch: inputData.branch,
      baseBranch: inputData.baseRef.replace(/^origin\//, ""),
      title: `feat(${inputData.projectId}): ${inputData.taskId} - ${projectName}`,
      body: `Task ${inputData.taskId} of change ${inputData.changeId}.`,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
      commitSha: inputData.commitSha,
    };
  },
});
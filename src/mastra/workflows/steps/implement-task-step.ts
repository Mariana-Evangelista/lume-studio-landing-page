import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { visualTreeSchema } from "../../agents/visual-analyzer";
import { createAstroBuilder } from "../../agents/astro-builder";

const execFileAsync = promisify(execFile);

export const implementTaskStep = createStep({
  id: "implement-task",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema
  }),
  outputSchema: z.object({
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
  retries: 1,
  execute: async ({ inputData }) => {
    const astroBuilder = createAstroBuilder(inputData.worktreePath);

    const prompt = `
    You are an expert Astro developer. Implement task ${inputData.taskId} inside this worktree.

    Hard rules:
    - Use Astro (.astro) for static content; React (.tsx) ONLY for interactive islands.
    - Use Tailwind classes only; NEVER <style> tags or style="" attributes.
    - Use react-icons for all interface icons.
    - Follow the VisualTree layout exactly (section order, layout type, constraints).
    - After editing, run "npm run build" and fix any errors before finishing.

    PageSpec:
    ${JSON.stringify(inputData.pageSpec, null, 2)}

    VisualTree:
    ${JSON.stringify(inputData.visualTree, null, 2)}
    `.trim();

    await astroBuilder.generate(prompt);

    const { stdout: status } = await execFileAsync(
      "git",
      ["status", "--porcelain"],
      { cwd: inputData.worktreePath },
    );

    if (!status.trim()) {
      throw new Error(
        `astro-builder did not modify any files for the task ${inputData.taskId}.`,
      );
    }

    await execFileAsync("git", ["add", "-A"], { cwd: inputData.worktreePath });
    await execFileAsync(
      "git",
      ["commit", "-m", `feat(${inputData.taskId}): implement task`],
      { cwd: inputData.worktreePath },
    );

    const { stdout: sha } = await execFileAsync(
      "git",
      ["rev-parse", "HEAD"],
      { cwd: inputData.worktreePath },
    );

    console.warn(`✅ [implement-task] Commit successfully completed: ${sha.trim()}\n`);

    return {
      ...inputData,
      commitSha: sha.trim(),
    };
  },
});
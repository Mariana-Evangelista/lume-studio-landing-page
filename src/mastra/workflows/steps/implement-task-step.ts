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
    visualTree: visualTreeSchema,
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
  retries: 0,
  execute: async ({ inputData }) => {
    const MAX_ATTEMPTS = 3;
    let lastError = "";
    let commitSha = "";

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      console.warn(`\n🤖 [implement-task] Attempt ${attempt}/${MAX_ATTEMPTS}...`);

      const astroBuilder = createAstroBuilder(inputData.worktreePath);

      const errorContext = lastError
        ? `\n\n⚠️ WARNING: Your previous attempt failed with the following error. Fix it:\n${lastError}`
        : "";

      const prompt = `
      You are an expert Astro developer. Implement task ${inputData.taskId} inside this worktree.

      Hard rules:
      - Use Astro (.astro) for static content; React (.tsx) ONLY for interactive islands.
      - Use Tailwind classes only; NEVER use <style> tags or style="" attributes.
      - Use react-icons for all interface icons.
      - Follow the VisualTree layout exactly (section order, layout type, constraints).

      PageSpec:
      ${JSON.stringify(inputData.pageSpec, null, 2)}

      VisualTree:
      ${JSON.stringify(inputData.visualTree, null, 2)}
      ${errorContext}
      `.trim();

      await astroBuilder.generate(prompt);

      const { stdout: status } = await execFileAsync(
        "git",
        ["status", "--porcelain"],
        { cwd: inputData.worktreePath },
      );

      if (!status.trim()) {
        lastError = `astro-builder did not modify any files for task ${inputData.taskId}.`;
        console.warn(
          `⚠️ [implement-task] The agent did not modify any files. Retrying...`,
        );
        continue;
      }

      await execFileAsync("git", ["add", "-A"], {
        cwd: inputData.worktreePath,
      });

      await execFileAsync(
        "git",
        ["commit", "-m", `feat(${inputData.taskId}): attempt ${attempt}`],
        { cwd: inputData.worktreePath },
      );

      try {
        console.warn(
          `🔨 [implement-task] Validating code (npm run build)...`,
        );

        await execFileAsync("npm", ["run", "build"], {
          cwd: inputData.worktreePath,
          shell: true,
        });

        const { stdout: sha } = await execFileAsync(
          "git",
          ["rev-parse", "HEAD"],
          { cwd: inputData.worktreePath },
        );

        commitSha = sha.trim();

        console.warn(
          `✅ [implement-task] Commit and build validated successfully: ${commitSha}\n`,
        );

        break;
      } catch (err) {
        const error = err as {
          stdout?: string;
          stderr?: string;
          message: string;
        };

        lastError = `Build error:\n${error.stdout}\n${error.stderr}`;

        console.warn(
          `⚠️ [implement-task] Build failed. The agent will attempt to fix it on the next retry.`,
        );
      }
    }

    if (!commitSha) {
      throw new Error(
        `The agent failed to generate valid code after ${MAX_ATTEMPTS} attempts. Last error: ${lastError}`,
      );
    }

    return {
      ...inputData,
      commitSha,
    };
  },
});
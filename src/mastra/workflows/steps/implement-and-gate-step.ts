import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { visualTreeSchema } from "../../agents/visual-analyzer";
import { createAstroBuilder } from "../../agents/astro-builder";
import { scanCode, scanSeo } from "./gate-utils";
import type { PageSpec } from "../../../engine/schemas";

const execFileAsync = promisify(execFile);

export const implementAndGateStep = createStep({
  id: "implement-and-gate",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    sectionId: z.string(),
    worktreePath: z.string(),
    branch: z.string(),
    baseRef: z.string(),
    visualTree: visualTreeSchema,
    attempts: z.number().default(0),
    gateError: z.string().optional(),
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
    visualTree: visualTreeSchema,
    attempts: z.number(),
    gateError: z.string().optional(),
    commitSha: z.string().optional(),
  }),
  execute: async ({ inputData }) => {
    const attempt = inputData.attempts + 1;
    console.warn(`\n🤖 [implement-and-gate] Attempt ${attempt}/3...`);

    const astroBuilder = createAstroBuilder(inputData.worktreePath);
    const errorContext = inputData.gateError
      ? `\n\n⚠️ WARNING: Your previous attempt failed. Fix the following issues:\n${inputData.gateError}`
      : "";

    
    const { taskId, taskDescription, sectionId } = inputData;
    const pageSpec = inputData.pageSpec as PageSpec;
    const visualTree = inputData.visualTree;

    let filteredPageSpec: PageSpec;
    let filteredVisualTree: typeof visualTree;

    if (inputData.sectionId && inputData.sectionId !== "global") {
      filteredPageSpec = {
        ...pageSpec,
        content: {
          ...pageSpec.content,
          sections: pageSpec.content.sections.filter(
            (s) => s.id === inputData.sectionId
          )
        }
      };
      
      filteredVisualTree = {
        ...visualTree,
        sections: visualTree.sections.filter(
          (s) => s.id === inputData.sectionId
        )
      };
    } else {
      filteredPageSpec = {
        ...pageSpec,
        content: { ...pageSpec.content, sections: [] }
      };
      filteredVisualTree = { 
        ...visualTree, 
        sections: [] 
      };
    }

    const prompt = `
    You are an expert Astro developer. Implement ONLY the task described below.
    CRITICAL: Use file system tools to create/modify files on disk.

    TASK ID: ${taskId}
    TARGET SECTION: ${sectionId}
    TASK DESCRIPTION: ${taskDescription}

    You are strictly forbidden from implementing any other section.
    If TARGET SECTION is "global", only create global configurations (like CSS variables, Tailwind config, or base layout).
    If TARGET SECTION is a specific ID, only implement the component for that section.

    PageSpec (filtered):
    ${JSON.stringify(filteredPageSpec, null, 2)}

    VisualTree (filtered):
    ${JSON.stringify(filteredVisualTree, null, 2)}


    BEFORE writing code:
    1. Check the available skills (astro-foundations, tailwind-tokens, react-icons, etc.)
    and load the ones relevant to this task using the "skill" tool.
    2. If you need up-to-date documentation for Astro, Tailwind, or react-icons,
    use Context7 (context7_resolve-library-id + context7_query-docs) before implementing.

    Hard rules:
    - Astro for static content, React ONLY for interactive islands.
    - Tailwind utilities only: never emit style blocks or inline style attributes.
    - Use react-icons for icons.
    - If you create or update tests, place them ONLY in 'tests/project/'. 
    - Do NOT touch files in 'tests/engine/'. Those are engine infrastructure tests.
    - CRITICAL: The root element of this component MUST have id="${inputData.sectionId}" (only if id different "global").
      Example: <section id="${inputData.sectionId}"> ... </section>
      This is required for the visual regression tests to work.

    PageSpec:
    ${JSON.stringify(inputData.pageSpec, null, 2)}

    VisualTree:
    ${JSON.stringify(inputData.visualTree, null, 2)}
    ${errorContext}
    `.trim();

    try {
      await astroBuilder.generate(prompt);

      const { stdout: status } = await execFileAsync(
        "git",
        ["status", "--porcelain"],
        { cwd: inputData.worktreePath }
      );

      if (!status.trim()) {
        throw new Error("No files were modified on disk.");
      }

      await execFileAsync("git", ["add", "-A"], {
        cwd: inputData.worktreePath,
      });

      await execFileAsync(
        "git",
        ["commit", "-m", `feat(${inputData.taskId}): attempt ${attempt}`],
        { cwd: inputData.worktreePath }
      );

      console.warn(
        `🔨 [implement-and-gate] Running build, lint, and typecheck validation...`
      );

      await execFileAsync("npm", ["run", "lint"], {
        cwd: inputData.worktreePath,
        shell: true,
      });

      await execFileAsync("npm", ["run", "typecheck"], {
        cwd: inputData.worktreePath,
        shell: true,
      });

      await execFileAsync("npm", ["run", "build"], {
        cwd: inputData.worktreePath,
        shell: true,
      });

      console.warn(
        `🛡️ [implement-and-gate] Running scanners (Code & SEO)...`
      );

      const pageSpec = inputData.pageSpec as PageSpec;
      const allowedLibraries = pageSpec?.libraries?.allowed ?? [];

      const codeViolations = await scanCode(
        inputData.worktreePath,
        allowedLibraries
      );

      if (codeViolations.length > 0) {
        throw new Error(
          `Code violations:\n${codeViolations
            .map(
              (v) =>
                `[${v.rule}] ${v.file}:${v.line} - ${v.snippet}`
            )
            .join("\n")}`
        );
      }

      const seoViolations = await scanSeo(
        inputData.worktreePath,
        pageSpec
      );

      if (seoViolations.length > 0) {
        throw new Error(
          `SEO violations:\n${seoViolations
            .map((v) => `[${v.rule}] ${v.file} - ${v.snippet}`)
            .join("\n")}`
        );
      }

      const { stdout: sha } = await execFileAsync(
        "git",
        ["rev-parse", "HEAD"],
        { cwd: inputData.worktreePath }
      );

      console.warn(`✅ [implement-and-gate] Attempt ${attempt} passed!`);

      return {
        ...inputData,
        attempts: attempt,
        gateError: undefined,
        commitSha: sha.trim(),
      };
    } catch (err) {
      const error = err as {
        stdout?: string;
        stderr?: string;
        message: string;
      };

      const errorMsg = `${error.message}\n${error.stdout || ""}\n${
        error.stderr || ""
      }`.trim();

      console.warn(
        `⚠️ [implement-and-gate] Attempt ${attempt} failed. Correction loop activated.`
      );

      return {
        ...inputData,
        attempts: attempt,
        gateError: errorMsg,
      };
    }
  },
});
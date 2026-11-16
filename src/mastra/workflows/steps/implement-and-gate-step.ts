import { createStep } from "@mastra/core/workflows";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { visualTreeSchema } from "../../agents/visual-analyzer";
import { createAstroBuilder } from "../../agents/astro-builder";
import {
  CLEAN_CODE_RULES,
  COPY_I18N_RULES,
  PRODUCTION_RULES,
  STYLING_RULES,
} from "../../agents/requirements";
import {
  commitAttemptChanges,
  getHeadSha,
  revertAttemptChanges,
} from "./attempt-changes";
import { scanCode, scanSeo } from "./gate-utils";
import { getTaskRunRepository } from "../../../engine/registry";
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
    pageId: z.string().optional(),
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
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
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
      ? `\n\n⚠️ WARNING: Your previous attempt failed. Fix the following issues in the product code:
${inputData.gateError}

Do not work around a gate by changing the workflow, the engine, the scripts, the PageSpec, or the tests under 'tests/engine/'. Fix the implementation instead.`
      : "";

    const { taskId, taskDescription, pageId, sectionId } = inputData;
    const pageSpec = inputData.pageSpec as PageSpec;
    const visualTree = inputData.visualTree;

    const targetPage = pageId
      ? (pageSpec.content.pages ?? []).find((page) => page.id === pageId)
      : undefined;

    if (pageId && !targetPage) {
      throw new Error(`Page "${pageId}" was not found in content.pages.`);
    }

    const targetSections = targetPage
      ? targetPage.sections
      : (pageSpec.content.sections ?? []);

    const componentDir = pageId
      ? `src/components/${pageId}/${sectionId}`
      : `src/components/${sectionId}`;
    const copyModule = pageId
      ? `src/i18n/sections/${pageId}/${sectionId}.ts`
      : `src/i18n/sections/${sectionId}.ts`;
    const typeModule = pageId
      ? `src/types/${pageId}/${sectionId}.ts`
      : `src/types/${sectionId}/index.ts`;
    const visualSectionId = pageId ? `${pageId}.${sectionId}` : sectionId;

    let filteredPageSpec: PageSpec;
    let filteredVisualTree: typeof visualTree;

    if (sectionId && sectionId !== "global") {
      const filteredSections = targetSections.filter(
        (section) => section.id === sectionId
      );

      filteredPageSpec = targetPage
        ? {
            ...pageSpec,
            content: {
              ...pageSpec.content,
              sections: [],
              pages: [{ ...targetPage, sections: filteredSections }]
            }
          }
        : {
            ...pageSpec,
            content: {
              ...pageSpec.content,
              sections: filteredSections
            }
          };

      filteredVisualTree = {
        ...visualTree,
        sections: visualTree.sections.filter(
          (section) =>
            section.id === visualSectionId || section.id === sectionId
        )
      };
    } else if (targetPage) {
      filteredPageSpec = {
        ...pageSpec,
        content: { ...pageSpec.content, sections: [], pages: [targetPage] }
      };
      filteredVisualTree = {
        ...visualTree,
        sections: []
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
    You are an expert Astro and Tailwind CSS developer. Implement ONLY the task described below.
    CRITICAL: Use file system tools to create/modify files on disk.

    TASK ID: ${taskId}
    TARGET PAGE: ${pageId ?? "single-page"}
    TARGET PAGE PATH: ${targetPage?.path ?? "/"}
    TARGET SECTION: ${sectionId}
    TASK DESCRIPTION: ${taskDescription}

    You are strictly forbidden from implementing any other page or section.
    If TARGET PAGE is "single-page", this is a landing page with content.sections.
    If TARGET PAGE is set, this is an institutional page from content.pages; implement only that page's target section.
    If TARGET SECTION is "global", only create global configurations (like CSS variables, Tailwind config, base layout, metadata, or shared navigation).

    PageSpec (filtered to your task):
    ${JSON.stringify(filteredPageSpec, null, 2)}

    VisualTree (filtered to your task):
    ${JSON.stringify(filteredVisualTree, null, 2)}

    === 🛠️ SKILLS TO LOAD ===
    BEFORE writing any code, you MUST check the available skills and load the ones relevant to this task using the "skill" tool:
    1. "building-components": For Vercel best practices on composition and accessibility.
    2. "web-design-guidelines": For Vercel Web Interface Guidelines (a11y, UX).
    3. "frontend-design": To ensure the visual direction is intentional and not generic.

    === 🚫 WORKFLOW OWNERSHIP ===
    - Do NOT run any git command (add, commit, push, checkout, reset, stash). The workflow commits and validates your changes.
    - Do NOT modify 'src/mastra/', 'src/engine/', 'tests/engine/', 'scripts/', 'openspec/', '.opencode/', or 'page-spec.json'.
      Those files belong to the workflow and are reverted automatically if touched.
    - Leave your changes on disk and report anything you could not fix in your final message.

    === 📐 ARCHITECTURE & FILE STRUCTURE ===
    - Componentization: Create a folder for this section in '${componentDir}/'.
      - The main entry point MUST be 'index.astro'.
      - Sub-components (e.g., MobileMenu.astro, HeaderRow.astro) must be in the same folder and imported into index.astro.
    - Scripts: If the component needs client-side behavior, create '${componentDir}/scripts/${sectionId}-behavior.ts' and import it in index.astro.
    - Utils: Shared utilities go in 'src/config', 'src/i18n', or 'src/components/ui'. Non-reusable utilities go in '${componentDir}/utils/'.
    - Types: All TypeScript interfaces and types must go in '${typeModule}'.
    - Copy: Visible copy is never authored in components. Section copy modules live in '${copyModule}' and read 'page-spec.json' through 'copyFromSpec' from 'src/i18n/page-spec.ts'. For multi-page sites, scope copy modules per page so identical section IDs do not collide.
    - HTML/SEO: The <head>, metatags, and SEO configuration MUST be in the base layout under 'src/layouts/', importing the shared SEO component from 'src/components/seo/'.

${COPY_I18N_RULES}

${CLEAN_CODE_RULES}

${PRODUCTION_RULES}

${STYLING_RULES}

    === 🚫 PROHIBITIONS ===
    - NEVER use style blocks (style tags) or inline style attributes.
    - Do not use 'px' unless technically necessary and justified; prefer canonical Tailwind utilities, then relative units.
    - Do NOT use 'grid' for simple row/column layouts.
    - Do NOT put types inside component files; use 'src/types/'.
    - If you create or update tests, place them ONLY in 'tests/project/'.
    - Do NOT touch files in 'tests/engine/'. Those are engine infrastructure tests.
    - Do NOT change the UI to make a test pass. Fix the test or the implementation instead.

    === 🎯 ROOT ELEMENT ID ===
    - CRITICAL: The root element of this component MUST have id="${sectionId}" (only if sectionId is different from "global").
      Example: <section id="${sectionId}"> ... </section>
      This is required for the visual regression tests to work.

    ${errorContext}
    `.trim();

    try {
      const headBefore = await getHeadSha(inputData.worktreePath);

      await astroBuilder.generate(prompt);

      const attemptChanges = await commitAttemptChanges(
        inputData.worktreePath,
        headBefore,
        `feat(${inputData.taskId}): attempt ${attempt}`,
      );

      if (attemptChanges.protectedFiles.length > 0) {
        await revertAttemptChanges(inputData.worktreePath, headBefore);

        throw new Error(
          `The builder modified files owned by the workflow and the attempt was reverted:\n` +
            attemptChanges.protectedFiles.map((file) => `- ${file}`).join("\n") +
            `\n\nFix the product code instead of the workflow, and never run git commands.`
        );
      }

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

      const sha = attemptChanges.head;

      console.warn(`✅ [implement-and-gate] Attempt ${attempt} passed!`);

      try {
        getTaskRunRepository().update(inputData.runId, {
          attempts: attempt,
          commitSha: sha,
          lastError: null,
        });
      } catch (persistError) {
        console.warn(
          `⚠️ [implement-and-gate] Could not persist attempt state: ${(persistError as Error).message}`
        );
      }

      return {
        ...inputData,
        attempts: attempt,
        gateError: undefined,
        commitSha: sha,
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

      const sha = await getHeadSha(inputData.worktreePath).catch(
        () => undefined
      );

      try {
        getTaskRunRepository().update(inputData.runId, {
          attempts: attempt,
          lastError: errorMsg,
          ...(sha ? { commitSha: sha } : {}),
        });
      } catch (persistError) {
        console.warn(
          `⚠️ [implement-and-gate] Could not persist attempt state: ${(persistError as Error).message}`
        );
      }

      return {
        ...inputData,
        attempts: attempt,
        gateError: errorMsg,
      };
    }
  },
});
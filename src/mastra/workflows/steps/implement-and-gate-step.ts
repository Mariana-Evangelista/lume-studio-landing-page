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
    taskTitle: z.string(),
    taskDescription: z.string(),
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
    You are an expert Astro and Tailwind CSS developer. Implement ONLY the task described below.
    CRITICAL: Use file system tools to create/modify files on disk.

    TASK ID: ${taskId}
    TARGET SECTION: ${sectionId}
    TASK DESCRIPTION: ${taskDescription}

    You are strictly forbidden from implementing any other section.
    If TARGET SECTION is "global", only create global configurations (like CSS variables, Tailwind config, or base layout).
    If TARGET SECTION is a specific ID, only implement the component for that section.

    PageSpec (filtered to your task):
    ${JSON.stringify(filteredPageSpec, null, 2)}

    VisualTree (filtered to your task):
    ${JSON.stringify(filteredVisualTree, null, 2)}

    === 🛠️ SKILLS TO LOAD ===
    BEFORE writing any code, you MUST check the available skills and load the ones relevant to this task using the "skill" tool:
    1. "building-components": For Vercel best practices on composition and accessibility.
    2. "web-design-guidelines": For Vercel Web Interface Guidelines (a11y, UX).
    3. "frontend-design": To ensure the visual direction is intentional and not generic.
    4. "git-commit": To format your commit message at the end.

    === 📐 ARCHITECTURE & FILE STRUCTURE ===
    - Componentization: Create a folder for this section in 'src/components/${sectionId}/'.
      - The main entry point MUST be 'index.astro'.
      - Sub-components (e.g., MobileMenu.astro, HeaderRow.astro) must be in the same folder and imported into index.astro.
    - Scripts: If the component needs client-side behavior, create 'src/components/${sectionId}/scripts/${sectionId}-behavior.ts' and import it in index.astro.
    - Utils: Reusable utilities go in 'src/utils/'. Non-reusable utilities go in 'src/components/${sectionId}/utils/'.
    - Types: All TypeScript interfaces and types must go in 'src/types/${sectionId}/index.ts'.
    - Copy: Visible copy is never authored in components. If multiple languages are required, section copy modules must live in src/i18n/sections/${sectionId}.ts and read page-spec.json through copyFromSpec from src/i18n/page-spec.ts. Otherwise, for a single language, the src/copy directory must be used instead.
    - HTML/SEO: The <head>, metatags, and SEO configuration MUST be in 'src/pages/index.astro', importing the layout from 'src/layouts/'.
    - Clean Code: Write readable, well-structured code following clean code principles.

    === 📚 COPY & I18N (CRITICAL) ===
    - page-spec.json is the ONLY source of visible copy. NEVER hardcode, duplicate, or re-type a user-facing string in components, layouts, section modules, or tests/project/.
    - The 'src/i18n/' folder MUST be used ONLY when the project has internationalization (more than one locale or an explicit i18n requirement). If there is no internationalization, do NOT create or use 'src/i18n/'; use 'src/copy/' instead, with the same structure and rules described below.
    - Section copy modules: 'src/i18n/sections/<sectionId>.ts' (with i18n) or 'src/copy/sections/<sectionId>.ts' (without i18n). Declare only the keys the section renders and read them with copyFromSpec("<sectionId>", keys).
    - Shared infrastructure stays at the root of the chosen folder. With i18n, 'src/i18n/': 'index.ts', 'locale.ts', 'store.ts', 'localized.ts', 'page-spec.ts'. Without i18n, 'src/copy/': only the files strictly needed (e.g. 'index.ts', 'page-spec.ts'); do NOT add locale-related files (locale.ts, store.ts, localized.ts) since there is nothing to localize. In both cases, do NOT create per-locale files (en.ts, pt.ts) or another copy registry.
    - Never keep both 'src/i18n/' and 'src/copy/' in the same project. Pick one according to whether internationalization exists.
    - If the filtered PageSpec does not contain a needed visible string, STOP and report the missing key in your final message. Do not invent copy.
    - Tests in 'tests/project/' must derive expected copy from 'tests/utils/copy.ts' or page-spec.json; never repeat literal copy in assertions.
    - Changing a text is a page-spec.json-only change. Production code and tests must pick it up automatically.

    === 📏 STYLING & LAYOUT RULES (CRITICAL) ===
    - RELATIVE UNITS ONLY: NEVER use 'px'. Always use 'rem', 'em', '%', 'vw', 'vh', or Tailwind spacing classes (p-4, m-8, gap-2, etc.).
    - TYPOGRAPHY: Use Tailwind's native text scale ('text-sm', 'text-base', 'text-lg', 'text-xl', etc.). NEVER use custom font-size.
    - BREAKPOINTS: Use ONLY Tailwind's native breakpoints ('sm:', 'md:', 'lg:', 'xl:', '2xl:'). 
    - MOBILE MENU: Must ONLY be visible on screens smaller than or equal to 'sm'. Use classes like 'sm:hidden' for the menu button and 'hidden sm:flex' for the desktop nav.
    - HEADER/NAVBAR/TOPBAR SPECIFIC RULE:
      - Do NOT use 'max-width' containers for the header.
      - Apply only horizontal padding (e.g., 'px-4 sm:px-8').
      - The layout MUST use Flexbox with 'justify-between' (e.g., 'flex items-center justify-between').
    - FLEX vs GRID: Use 'flex' for 1D layouts (rows/columns like navbars, button groups). Use 'grid' ONLY for 2D layouts (galleries, card grids).
    - IMAGES/ICONS: Use relative sizing (e.g., 'w-full', 'h-auto', 'w-6', 'h-6') instead of fixed pixel dimensions.

    === 🚫 PROHIBITIONS ===
    - NEVER use style blocks (style tags) or inline style attributes. 
    - NEVER hardcode 'px' values.
    - Do NOT use 'grid' for simple row/column layouts.
    - Do NOT put types inside component files; use 'src/types/'.
    - If you create or update tests, place them ONLY in 'tests/project/'. 
    - Do NOT touch files in 'tests/engine/'. Those are engine infrastructure tests.

    === 🎯 ROOT ELEMENT ID ===
    - CRITICAL: The root element of this component MUST have id="${sectionId}" (only if sectionId is different from "global").
      Example: <section id="${sectionId}"> ... </section>
      This is required for the visual regression tests to work.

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
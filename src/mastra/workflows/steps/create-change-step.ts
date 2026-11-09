import { createStep } from "@mastra/core/workflows";
import { promisify } from "node:util";
import { writeFile, mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  createSpecPlanner,
  specTasksResponseSchema,
} from "../../agents/spec-planner";
import { PLANNING_REQUIREMENTS } from "../../agents/requirements";

import { exec } from "node:child_process";
const execAsync = promisify(exec);

function extractJson(text: string): string {
  const trimmed = text.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`No JSON in the spec-planner response: ${text.slice(0, 200)}`);
  }
  return withoutFences.slice(start, end + 1);
}

function normalizeSpecTasks(rawJson: unknown): unknown {
  if (!rawJson || typeof rawJson !== "object" || !Array.isArray((rawJson as Record<string, unknown>).tasks)) return rawJson;

  const normalizedTasks = ((rawJson as Record<string, unknown>).tasks as unknown[]).map((task: unknown) => {
    if (!task || typeof task !== "object" || Array.isArray(task)) return task;

    const normalizedTask = { ...task } as Record<string, unknown>;
    if (typeof normalizedTask.acceptance === "string") {
      normalizedTask.acceptance = normalizedTask.acceptance.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    }
    if (typeof normalizedTask.files === "string") {
      normalizedTask.files = normalizedTask.files.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    }
    return normalizedTask;
  });

  return { ...rawJson, tasks: normalizedTasks };
}

export const createChangeStep = createStep({
  id: "create-change",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  retries: 2,
  execute: async ({ inputData }) => {
    const siteType =
      (inputData.pageSpec as { project?: { siteType?: string } })?.project
        ?.siteType ?? "landing";
    const changeId = `add-${inputData.projectId}-${siteType}`;
    const changeDir = join(process.cwd(), "openspec", "changes", changeId);
    const tasksPath = join(changeDir, "tasks.md");
    const archiveDir = join(process.cwd(), "openspec", "changes", "archive");

    try {
      const archivedDirs = await readdir(archiveDir);
      if (archivedDirs.some((d) => d.includes(changeId))) {
        throw new Error(
          `Change "${changeId}" has already been archived. All tasks are complete. Nothing left to do.`
        );
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT" && !(err as Error).message.includes("already been archived")) {
        throw err;
      }
      if ((err as Error).message.includes("already been archived")) {
        throw err;
      }
    }

    try {
      await readFile(tasksPath, "utf-8");
      console.warn(`tasks.md already exists. Skipping generation.`);
      return {
        runId: inputData.runId,
        pageSpec: inputData.pageSpec,
        projectId: inputData.projectId,
        changeId,
        taskId: "pending",
      };
    } catch {
      void 0
    }

    try {
      await readFile(tasksPath, "utf-8");
      console.warn(`tasks.md already exists. Skipping generation.`);
      return {
        runId: inputData.runId,
        pageSpec: inputData.pageSpec,
        projectId: inputData.projectId,
        changeId,
        taskId: "pending",
      };
    } catch {
      void 0
    }

    try {
      await execAsync(`openspec new change ${changeId}`, {
      cwd: process.cwd(),
    });
    } catch (err) {
      if ((err as Error).message.includes("already exists")) {
        console.warn(`Change ${changeId} already exists, continuing...`);
      } else {
        throw err;
      }
    }

    const specPlanner = createSpecPlanner();

    const prompt = `
    Return ONLY valid JSON. No prose, no markdown fences, no explanations.

    JSON schema:
    ${JSON.stringify(z.toJSONSchema(specTasksResponseSchema), null, 2)}

    You are a technical planner and UX expert. Given the PageSpec below, produce a minimal, reviewable list of tasks.

    === 🛠️ SKILLS TO LOAD ===
    Before planning, you MUST load and follow these skills:
    1. "landing-page-convertion-audit": Ensure tasks are planned with conversion in mind (CTAs, hierarchy).
    2. "frontend-design": Ensure tasks dictate an intentional aesthetic direction (not generic AI look).

    === 📋 PLANNING RULES ===
    1. Each task must be small enough to produce one reviewable PR.
    2. Group by vertical slice (Header, Hero, About, Services, etc.).
    3. Do NOT mix global configs (theme, tailwind) with specific sections.
    4. When planning a section, group ALL its sub-components into a single task. For example, the Header task must include the MobileMenu and HeaderRow, instructing the implementer to create 'src/components/header/index.astro' and its sub-components.
    5. COPY STANDARD: every visible string comes from page-spec.json. Plan section copy modules as 'src/i18n/sections/<sectionId>.ts', reading the spec through 'copyFromSpec'. Never plan hardcoded copy, per-locale files (en.ts/pt.ts), or a parallel copy registry. When a task changes text, page-spec.json is the only copy file to edit; tests must derive expectations from the spec (tests/utils/copy.ts).

${PLANNING_REQUIREMENTS}

    === 📝 FORMATTING RULES ===
    - You must group tasks under a markdown heading (##).
    - Each task must be a markdown checkbox (- [ ]).
    - The heading MUST be on its own line.
    - The checkbox MUST be on the next line, starting with the task ID.
    - Do NOT put the heading and the checkbox on the same line.
    - Do NOT merge the task ID into the heading.

    CORRECT FORMAT EXAMPLE:
    ## 1. Theme Foundation
    - [ ] 1.1 [section:global] Configure Tailwind theme and design tokens
    ## 2. Home Page
    - [ ] 2.1 [page:home] [section:hero] Implement Home Hero
    - [ ] 2.2 [page:home] [section:services] Implement Home Services
    ## 3. About Page
    - [ ] 3.1 [page:about] [section:hero] Implement About Hero

    INCORRECT FORMAT (DO NOT DO THIS):
    ## 1.1 — - [ ] 1.1 Set up design tokens

    PageSpec:
    ${JSON.stringify(inputData.pageSpec, null, 2)}
    `.trim();

    const response = await specPlanner.generate(prompt);
    const raw = extractJson(response.text);

    const parsedRaw = JSON.parse(raw);
    const normalized = normalizeSpecTasks(parsedRaw);

    const parsed = specTasksResponseSchema.parse(normalized);
    const tasks = parsed.tasks;

    if (tasks.length === 0) {
      throw new Error("spec-planner did not generate any tasks.");
    }

    await mkdir(changeDir, { recursive: true });

    const tasksMd = [
      `# Tasks for ${changeId}`,
      "",
      ...tasks.map((t) =>
        [

          `## ${t.title}`,
          "",
          `- [ ] ${t.id} ${t.pageId ? `[page:${t.pageId}] ` : ""}[section:${t.sectionId || "global"}] ${t.description}`,
          "",
          `**Files:** ${t.files.join(", ")}`,
          "",
          `**Acceptance:**`,
          ...t.acceptance.map((a) => `- ${a}`),
          "",
        ].join("\n"),
      ),
    ].join("\n");

    await writeFile(tasksPath, tasksMd, "utf-8");

    return {
      runId: inputData.runId,
      pageSpec: inputData.pageSpec,
      projectId: inputData.projectId,
      changeId,
      taskId: tasks[0].id,
    };
  },
});
import { exec } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { restoreArchivedChange } from "../../../engine/lifecycles/openspec-change";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";
import { TasksFileSchema } from "../../../engine/schemas";
import { createSpecPlanner } from "../../agents/spec-planner";
import { persistTaskState, readTasksFile, writeTasksFile, writeTasksMarkdown } from "../tasks";

const execAsync = promisify(exec);

function extractJson(text: string): string {
  const withoutFences = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`No JSON in the spec-planner response: ${text.slice(0, 500)}`);
  }
  return withoutFences.slice(start, end + 1);
}

function normalizeTasks(raw: unknown, changeId: string) {
  const record = raw as { tasks?: unknown };
  const tasks = Array.isArray(record.tasks) ? record.tasks : [];
  const normalized = tasks.map((value, index) => {
    const task = value as Record<string, unknown>;
    const files = task.files as { owned?: unknown; readOnly?: unknown } | string[] | undefined;
    return {
      id: typeof task.id === "string" ? task.id : `T${index + 1}`,
      title: typeof task.title === "string" ? task.title : `Task ${index + 1}`,
      description: typeof task.description === "string" ? task.description : `Implement task ${index + 1}`,
      agent: typeof task.agent === "string" ? task.agent : "astro-builder",
      pageId: typeof task.pageId === "string" ? task.pageId : undefined,
      sectionId: typeof task.sectionId === "string" ? task.sectionId : undefined,
      files: Array.isArray(files)
        ? { owned: files, readOnly: [] }
        : {
            owned: Array.isArray(files?.owned) ? files.owned : [],
            readOnly: Array.isArray(files?.readOnly) ? files.readOnly : [],
          },
      acceptance: Array.isArray(task.acceptance) && task.acceptance.length > 0
        ? task.acceptance
        : ["Task implemented and gates pass"],
      behaviors: Array.isArray(task.behaviors) ? task.behaviors : [],
      skills: Array.isArray(task.skills) ? task.skills : [],
      quality: Array.isArray(task.quality)
        ? task.quality.filter((value): value is string => typeof value === "string")
        : [],
      dependsOn: Array.isArray(task.dependsOn) ? task.dependsOn : [],
      status: "pending",
    };
  });

  return TasksFileSchema.parse({ changeId, tasks: normalized });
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
    const normalized = normalizePageSpec(inputData.pageSpec);
    if (!normalized.success) {
      throw new Error(`Invalid PageSpec: ${normalized.errors.map((error) => error.message).join("; ")}`);
    }

    const spec = normalized.data;
    const changeId = `add-${inputData.projectId}-${spec.project.siteType}`;
    const changeDir = join(process.cwd(), "openspec", "changes", changeId);
    const tasksPath = join(changeDir, "tasks.json");

    if (!(await fileExists(tasksPath))) {
      await restoreArchivedChange(
        changeId,
        changeDir,
        join(process.cwd(), "openspec", "changes"),
      );
    }

    if (await fileExists(tasksPath)) {
      const tasks = await readTasksFile(changeDir);
      return { ...inputData, changeId, taskId: tasks.tasks[0]?.id ?? "pending" };
    }

    try {
      await execAsync(`openspec new change ${changeId}`, { cwd: process.cwd() });
    } catch (error) {
      const message = (error as Error).message;
      if (!message.includes("already exists")) {
        throw error;
      }
      console.warn(`Change ${changeId} already exists; continuing.`);
    }

    const planner = createSpecPlanner();
    const prompt = `You are planning an Astro website build. Return ONLY valid JSON matching this schema:
${JSON.stringify(z.toJSONSchema(TasksFileSchema), null, 2)}

Rules:
- One task per reviewable PR. Group by vertical slice, not by layer.
- Use only these agents: astro-builder, sanity-integrator, seo-auditor, qa-reviewer, cro-auditor.
- Use sanity-integrator only when integrations.sanity exists.
- PageSpec v2 is orchestration only. Copy comes from prototype/copy.json and is materialized into src/static-data. Do not put copy in tasks.
- The builder must rewrite the design from the manifest; it must not read, copy, transcribe or mechanically translate prototype code.
- When content.pages is defined, every page-scoped task must set pageId to the matching page id. The page path is the route the builder must render, including any locale prefix.
- Each page has its own design manifest at .workflow/design-manifests/<pageId>.json. Do not assume a single .workflow/design-manifest.json.
- Single locale: no src/i18n, no locale routes, no hreflang. Multi locale: src/i18n only for routing and locale resolution; localized routes reuse the same page design and read copy from src/static-data/<locale>.
- Each task must declare files.owned, files.readOnly, acceptance, behaviors, skills, quality and dependsOn.
- Product acceptance must include npm run check:code-quality and the behavior/visual tests for the slice.
- Quality rules for every task: no comments in product code; English semantic identifiers; no px; canonical Tailwind utilities; only src/styles/global.css as product CSS; no style tags, style attributes, set:html, inline scripts or inline event handlers; static Astro with React islands only for interaction; scripts split by functionality and loaded on demand.
- Prefer cohesive modules and vertical slices. Without a line-count quota, avoid both one-function files and modules mixing unrelated utilities, state or responsibilities.
- Never plan edits to src/mastra, src/engine, openspec, scripts, prototype, page-spec*, lockfiles or config files.
- Keep tasks small enough to review in one PR.

PageSpec v2:
${JSON.stringify(spec, null, 2)}

Return JSON with shape {"changeId":"${changeId}","tasks":[...]}.`;

    const response = await planner.generate(prompt);
    const tasks = normalizeTasks(JSON.parse(extractJson(response.text)), changeId);
    if (tasks.tasks.length === 0) {
      throw new Error("The spec planner returned no tasks.");
    }

    await mkdir(changeDir, { recursive: true });
    await writeTasksFile(changeDir, tasks);
    await writeTasksMarkdown(changeDir, tasks);
    await persistTaskState(
      process.cwd(),
      changeDir,
      `chore(workflow): plan ${changeId}`,
    );

    return { ...inputData, changeId, taskId: tasks.tasks[0]?.id ?? "pending" };
  },
});

async function fileExists(path: string): Promise<boolean> {
  try {
    const { access } = await import("node:fs/promises");
    await access(path);
    return true;
  } catch {
    return false;
  }
}

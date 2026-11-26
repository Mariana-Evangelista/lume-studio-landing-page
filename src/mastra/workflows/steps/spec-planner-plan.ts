import { z } from "zod";
import { TasksFileSchema, type PageSpecV2, type TasksFile } from "../../../engine/schemas";

export type SpecPlannerResponse = {
  text: string;
};

export type SpecPlanner = {
  generate: (prompt: string) => Promise<SpecPlannerResponse>;
};

const PLANNING_RULES = `Rules:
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
- Keep tasks small enough to review in one PR.`;

function responseContract(changeId: string): string {
  return `Answer with one JSON object and nothing else. Do not call tools, do not read files and do not write files: the workflow persists .workflow/tasks.json and .workflow/tasks.md from your answer.

Return JSON with shape {"changeId":"${changeId}","tasks":[...]} matching this schema:
${JSON.stringify(z.toJSONSchema(TasksFileSchema), null, 2)}`;
}

export function buildPlanningPrompt(spec: PageSpecV2, changeId: string): string {
  return `You are planning an Astro website build. The complete PageSpec v2 is below.

${responseContract(changeId)}

${PLANNING_RULES}

PageSpec v2:
${JSON.stringify(spec, null, 2)}`;
}

function sectionSummary(sections: PageSpecV2["content"]["sections"]) {
  return sections.map((section) => ({
    id: section.id,
    type: section.type,
    order: section.order,
  }));
}

function compactSpec(spec: PageSpecV2) {
  const pages = spec.content.pages;
  return {
    project: {
      id: spec.project.id,
      name: spec.project.name,
      siteType: spec.project.siteType,
      defaultLocale: spec.project.defaultLocale,
      locales: spec.project.locales,
    },
    integrations: spec.integrations?.sanity
      ? { sanity: { projectId: spec.integrations.sanity.projectId } }
      : undefined,
    content:
      pages.length > 0
        ? {
            pages: pages.map((page) => ({
              id: page.id,
              path: page.path,
              name: page.name,
              type: page.type,
              sections: sectionSummary(page.sections),
            })),
          }
        : { sections: sectionSummary(spec.content.sections) },
    seo: spec.seo,
    acceptance: { routes: spec.acceptance.routes },
  };
}

export function buildCompactPlanningPrompt(spec: PageSpecV2, changeId: string): string {
  return `You are planning an Astro website build. The PageSpec v2 summary is below.

${responseContract(changeId)}

${PLANNING_RULES}

PageSpec v2 summary:
${JSON.stringify(compactSpec(spec), null, 2)}`;
}

export function extractJson(text: string): string {
  const withoutFences = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`No JSON in the spec-planner response: ${text.slice(0, 500)}`);
  }
  return withoutFences.slice(start, end + 1);
}

export function normalizeTasks(raw: unknown, changeId: string): TasksFile {
  const record = raw as { tasks?: unknown };
  const tasks = Array.isArray(record.tasks) ? record.tasks : [];
  const normalized = tasks.map((value, index) => {
    const task = value as Record<string, unknown>;
    const files = task.files as { owned?: unknown; readOnly?: unknown } | string[] | undefined;
    return {
      id: typeof task.id === "string" ? task.id : `T${index + 1}`,
      title: typeof task.title === "string" ? task.title : `Task ${index + 1}`,
      description:
        typeof task.description === "string" ? task.description : `Implement task ${index + 1}`,
      agent: typeof task.agent === "string" ? task.agent : "astro-builder",
      pageId: typeof task.pageId === "string" ? task.pageId : undefined,
      sectionId: typeof task.sectionId === "string" ? task.sectionId : undefined,
      files: Array.isArray(files)
        ? { owned: files, readOnly: [] }
        : {
            owned: Array.isArray(files?.owned) ? files.owned : [],
            readOnly: Array.isArray(files?.readOnly) ? files.readOnly : [],
          },
      acceptance:
        Array.isArray(task.acceptance) && task.acceptance.length > 0
          ? task.acceptance
          : ["Task implemented and gates pass"],
      behaviors: Array.isArray(task.behaviors) ? task.behaviors : [],
      skills: Array.isArray(task.skills) ? task.skills : [],
      quality: Array.isArray(task.quality)
        ? task.quality.filter((entry): entry is string => typeof entry === "string")
        : [],
      dependsOn: Array.isArray(task.dependsOn) ? task.dependsOn : [],
      status: "pending",
    };
  });

  return TasksFileSchema.parse({ changeId, tasks: normalized });
}

export async function planTasks(
  createPlanner: () => SpecPlanner,
  spec: PageSpecV2,
  changeId: string,
): Promise<TasksFile> {
  const attempts = [
    { label: "full PageSpec", prompt: buildPlanningPrompt(spec, changeId) },
    { label: "PageSpec summary", prompt: buildCompactPlanningPrompt(spec, changeId) },
  ];
  const failures: string[] = [];

  for (const attempt of attempts) {
    const planner = createPlanner();
    try {
      const response = await planner.generate(attempt.prompt);
      return normalizeTasks(JSON.parse(extractJson(response.text)), changeId);
    } catch (error) {
      failures.push(
        `[${attempt.label}] ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  throw new Error(`The spec planner did not return valid tasks:\n${failures.join("\n")}`);
}

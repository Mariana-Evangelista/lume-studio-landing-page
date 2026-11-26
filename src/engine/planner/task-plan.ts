import { EngineFailureError } from "../failures/failure";
import type { PageSpecV2 } from "../schemas/page-spec-v2";
import { TasksFileSchema, type TasksFile, type WorkflowTask } from "../schemas/workflow-task";

const COMMON_QUALITY = [
  "No comments in product code.",
  "Use English semantic identifiers.",
  "Do not use px; use canonical Tailwind utilities or relative units.",
  "Keep src/styles/global.css as the only product CSS file.",
  "Do not use style tags, style attributes, set:html, inline scripts or inline event handlers.",
  "Hydrate React islands only for interaction.",
];

const PROTECTED_PREFIXES = [
  "src/mastra/",
  "src/engine/",
  "tests/engine/",
  "scripts/",
  "openspec/",
  ".opencode/",
  "prototype/",
];

const GENERATED_OWNED_PREFIXES = ["src/styles/"];

const PROTECTED_PATHS = [
  "page-spec.json",
  "page-spec.schema.json",
  "package.json",
  "package-lock.json",
  "astro.config.mjs",
  "astro.config.ts",
  "playwright.config.ts",
  "tsconfig.json",
  "eslint.config.mjs",
  "opencode.json",
  "AGENTS.md",
  "README.md",
  ".gitignore",
  "src/config/site.ts",
];

type PageTarget = {
  pageId: string;
  path: string;
  sections: PageSpecV2["content"]["sections"];
  source?: string;
};

type TaskEntry = {
  task: WorkflowTask;
  pageId: string;
  sectionId: string;
};

function taskSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "task"
  );
}

function taskId(index: number, name: string): string {
  return `${String(index).padStart(2, "0")}-${taskSlug(name)}`;
}

function pagePath(pageId: string, path: string): string {
  const normalized = path.replace(/^\/+|\/+$/g, "");
  if (!normalized) {
    return "src/pages/index.astro";
  }
  if (pageId === "index" && normalized === "index") {
    return "src/pages/index.astro";
  }
  return `src/pages/${normalized}.astro`;
}

function pageTargets(spec: PageSpecV2): PageTarget[] {
  if (spec.content.pages.length > 0) {
    return spec.content.pages.map((page) => ({
      pageId: page.id,
      path: page.path,
      sections: page.sections,
      source: page.source,
    }));
  }

  return [
    {
      pageId: "home",
      path: "/",
      sections: spec.content.sections,
      source: spec.designReference.type === "prototype" ? spec.designReference.entry : undefined,
    },
  ];
}

function sectionBehaviors(
  behaviors: PageSpecV2["behaviors"],
  pageId: string,
  sectionId: string,
): string[] {
  return behaviors
    .filter(
      (behavior) =>
        behavior.target.includes(sectionId) ||
        behavior.id.includes(sectionId) ||
        behavior.target.includes(pageId),
    )
    .map((behavior) => behavior.id);
}

function sectionTaskName(page: PageTarget, sectionId: string, pageCount: number): string {
  return pageCount > 1 ? `${page.pageId}-${sectionId}` : sectionId;
}

function sectionOwnedFiles(page: PageTarget, sectionId: string, pageCount: number): string[] {
  const name = sectionTaskName(page, sectionId, pageCount);
  return [
    `src/components/sections/${sectionId}/**`,
    `tests/project/visual/${name}.spec.ts`,
    `tests/project/visual/${name}.spec.ts-snapshots/**`,
  ];
}

function sectionReadOnlyFiles(page: PageTarget): string[] {
  return [
    "page-spec.json",
    `.workflow/design-manifests/${page.pageId}.json`,
    "src/styles/global.css",
    "src/layouts/**",
    "src/static-data/**",
    pagePath(page.pageId, page.path),
  ];
}

function quality(): string[] {
  return [...COMMON_QUALITY];
}

function isProtected(path: string): boolean {
  const normalized = path.replace(/^\.\//, "");
  return (
    PROTECTED_PATHS.includes(normalized) ||
    PROTECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  );
}

function assertCoverage(
  spec: PageSpecV2,
  entries: TaskEntry[],
  tasks: TasksFile,
  routes: string[],
): string[] {
  const issues: string[] = [];
  const pageIds = new Set(pageTargets(spec).map((page) => page.pageId));
  const sectionIdsByPage = new Map(
    pageTargets(spec).map((page) => [
      page.pageId,
      new Set(page.sections.map((section) => section.id)),
    ]),
  );
  const coveredSections = new Set(
    entries
      .filter((entry) => entry.sectionId !== "global")
      .map((entry) => `${entry.pageId}:${entry.sectionId}`),
  );
  const coveredBehaviors = new Set(entries.flatMap((entry) => entry.task.behaviors));

  for (const page of pageTargets(spec)) {
    if (page.sections.length === 0) {
      issues.push(`Page "${page.pageId}" has no sections.`);
    }
    if (!entries.some((entry) => entry.pageId === page.pageId)) {
      issues.push(`Page "${page.pageId}" has no task.`);
    }
    for (const section of page.sections) {
      if (!section.copyKey && !section.copy) {
        issues.push(`Section "${page.pageId}:${section.id}" has no copyKey and no inline copy.`);
      }
      if (!coveredSections.has(`${page.pageId}:${section.id}`)) {
        issues.push(`Section "${page.pageId}:${section.id}" has no dedicated task.`);
      }
    }
  }

  for (const behavior of spec.behaviors) {
    if (!coveredBehaviors.has(behavior.id)) {
      issues.push(`Behavior "${behavior.id}" is not assigned to a task.`);
    }
  }

  if (routes.length > 0 && !entries.some((entry) => entry.task.agent === "qa-reviewer")) {
    issues.push("Routes are declared but the plan has no qa-reviewer task.");
  }

  for (const entry of entries) {
    const task = entry.task;
    if (task.pageId && !pageIds.has(task.pageId)) {
      issues.push(`Task "${task.id}" references unknown page "${task.pageId}".`);
    }
    if (
      task.sectionId &&
      task.sectionId !== "global" &&
      task.pageId &&
      !sectionIdsByPage.get(task.pageId)?.has(task.sectionId)
    ) {
      issues.push(`Task "${task.id}" references unknown section "${task.sectionId}".`);
    }
    if (task.files.owned.length === 0) {
      issues.push(`Task "${task.id}" owns no files.`);
    }
    for (const owned of task.files.owned) {
      if (isProtected(owned)) {
        issues.push(`Task "${task.id}" owns protected path "${owned}".`);
      }
      if (GENERATED_OWNED_PREFIXES.some((prefix) => owned.startsWith(prefix))) {
        issues.push(`Task "${task.id}" owns generated path "${owned}".`);
      }
    }
  }

  const order = new Map(tasks.tasks.map((task, index) => [task.id, index]));
  for (const task of tasks.tasks) {
    for (const dependency of task.dependsOn) {
      const dependencyIndex = order.get(dependency);
      const taskIndex = order.get(task.id);
      if (dependencyIndex === undefined || taskIndex === undefined) {
        continue;
      }
      if (dependencyIndex >= taskIndex) {
        issues.push(`Task "${task.id}" must depend on an earlier task, not "${dependency}".`);
      }
    }
  }

  return issues;
}

export function buildTaskPlan(spec: PageSpecV2, changeId: string): TasksFile {
  const pages = pageTargets(spec);
  const pageCount = pages.length;
  const entries: TaskEntry[] = [];
  let index = 1;
  const allSectionIds = pages.flatMap((page) => page.sections.map((section) => section.id));
  const sectionBehaviorsAll = spec.behaviors.filter(
    (behavior) =>
      !pages.some((page) =>
        page.sections.some(
          (section) =>
            behavior.target.includes(section.id) ||
            behavior.id.includes(section.id) ||
            behavior.target.includes(page.pageId),
        ),
      ),
  );

  const foundationId = taskId(index, "foundation");
  index += 1;

  entries.push({
    pageId: pages[0]?.pageId ?? "index",
    sectionId: "global",
    task: {
      id: foundationId,
      title: `[${pages[0]?.pageId ?? "index"}] Foundation: layout, global tokens and copy module`,
      description: `Create the Astro layout, global theme tokens, static-data copy module and page shells for ${spec.project.name}.`,
      agent: "astro-builder",
      pageId: pages[0]?.pageId ?? "index",
      sectionId: "global",
      files: {
        owned: [
          "src/layouts/**",
          "src/pages/**",
          "src/static-data/**",
          "src/components/seo/**",
          "src/components/sections/**",
          "tests/project/fixtures/**",
        ],
        readOnly: [
          "page-spec.json",
          "src/styles/global.css",
          "src/config/site.ts",
          ".workflow/design-manifests/**",
          "prototype/**",
        ],
      },
      acceptance: [
        "The project builds with npm run build.",
        `Sections render in PageSpec order: ${allSectionIds.join(", ")}.`,
        "Visible copy resolves from src/static-data for every copyKey.",
        "Global theme tokens are generated with npm run content:materialize; do not edit src/styles/global.css directly.",
        "SEO head renders title and description from the PageSpec.",
        "npm run check:code-quality passes for the touched files.",
      ],
      behaviors: sectionBehaviorsAll.map((behavior) => behavior.id),
      skills: ["prototype-to-astro", "astro-production", "building-components", "frontend-design"],
      quality: quality(),
      dependsOn: [],
      status: "pending",
    },
  });

  const sectionTaskIds: string[] = [];
  for (const page of pages) {
    const sorted = [...page.sections].sort((left, right) => left.order - right.order);
    for (const section of sorted) {
      const id = taskId(index, sectionTaskName(page, section.id, pageCount));
      index += 1;
      sectionTaskIds.push(id);
      const behaviors = sectionBehaviors(spec.behaviors, page.pageId, section.id);
      entries.push({
        pageId: page.pageId,
        sectionId: section.id,
        task: {
          id,
          title: `[${page.pageId}] Section: ${section.id}`,
          description: `Build the ${section.id} section for ${spec.project.name} from the design manifest and materialized copy.`,
          agent: "astro-builder",
          pageId: page.pageId,
          sectionId: section.id,
          files: {
            owned: sectionOwnedFiles(page, section.id, pageCount),
            readOnly: sectionReadOnlyFiles(page),
          },
          acceptance: [
            `Section "${section.id}" renders the copy for copyKey "${section.copyKey ?? section.id}".`,
            "Markup is semantic and responsive for the configured viewports.",
            "Desktop, tablet and mobile visual snapshots are committed.",
            "The section is covered by the page e2e route test.",
            "npm run check:code-quality passes for the touched files.",
            ...behaviors.map(
              (behavior) => `Behavior "${behavior}" is covered by an automated test.`,
            ),
          ],
          behaviors,
          skills: ["astro-production", "building-components", "frontend-design", "playwright-cli"],
          quality: quality(),
          dependsOn: [foundationId],
          status: "pending",
        },
      });
    }
  }

  const seoId = taskId(index, "seo-assets-404");
  index += 1;
  entries.push({
    pageId: pages[0]?.pageId ?? "index",
    sectionId: "global",
    task: {
      id: seoId,
      title: `[${pages[0]?.pageId ?? "index"}] SEO, assets and 404`,
      description: `Implement metadata, sitemap, robots, manifest, icons and the localized 404 page for ${spec.project.name}.`,
      agent: "seo-auditor",
      pageId: pages[0]?.pageId ?? "index",
      sectionId: "global",
      files: {
        owned: [
          "src/pages/404.astro",
          "src/pages/robots.txt.ts",
          "src/pages/sitemap.xml.ts",
          "src/pages/site.webmanifest.ts",
          "src/components/seo/StructuredMeta.astro",
          "public/favicon.ico",
          "public/favicon.svg",
          "public/apple-touch-icon.png",
          "public/icon-192.png",
          "public/icon-512.png",
          "public/og.png",
          "public/site.webmanifest",
          "tests/project/seo.spec.ts",
        ],
        readOnly: [
          "page-spec.json",
          "src/components/seo/SeoHead.astro",
          "src/layouts/**",
          "src/static-data/**",
          "src/styles/global.css",
        ],
      },
      acceptance: [
        "SEO title, description, canonical and robots match the PageSpec.",
        "Sitemap and robots output every indexable route.",
        "The 404 page uses noindex,follow and localized copy.",
        "Manifest, icons and the Open Graph image are present.",
        "tests/project/seo.spec.ts passes.",
        "npm run build and npm run check:security pass.",
      ],
      behaviors: [],
      skills: ["seo-audit", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [foundationId],
      status: "pending",
    },
  });

  let sanityId: string | undefined;
  if (spec.integrations.sanity) {
    sanityId = taskId(index, "sanity-overrides-preview");
    index += 1;
    entries.push({
      pageId: pages[0]?.pageId ?? "index",
      sectionId: "global",
      task: {
        id: sanityId,
        title: `[${pages[0]?.pageId ?? "index"}] Sanity overrides and preview`,
        description: `Add the server-side Sanity resolver, allowlist and on-demand preview for ${spec.project.name}.`,
        agent: "sanity-integrator",
        pageId: pages[0]?.pageId ?? "index",
        sectionId: "global",
        files: {
          owned: [
            "src/sanity/**",
            "src/pages/preview/**",
            "src/pages/admin/**",
            "tests/project/sanity-resolver.spec.ts",
          ],
          readOnly: [
            "page-spec.json",
            "docs/sanity-preview.md",
            "src/static-data/site-content.ts",
            "src/static-data/types.ts",
            "src/layouts/**",
            "src/pages/index.astro",
          ],
        },
        acceptance: [
          "Sanity values are server-only and validated against the allowlist.",
          "Missing or invalid values fall back to static-data copy.",
          "Preview is on demand and noindex when configured.",
          "Components never query Sanity directly and no secrets reach the client.",
          "tests/project/sanity-resolver.spec.ts passes.",
          "npm run build and npm run check:imports pass.",
        ],
        behaviors: [],
        skills: ["astro-production", "building-components", "frontend-design", "seo-audit"],
        quality: quality(),
        dependsOn: [foundationId, seoId],
        status: "pending",
      },
    });
  }

  const qaId = taskId(index, "e2e-and-gates");
  index += 1;
  entries.push({
    pageId: pages[0]?.pageId ?? "index",
    sectionId: "global",
    task: {
      id: qaId,
      title: `[${pages[0]?.pageId ?? "index"}] End-to-end tests and gates`,
      description: `Cover every route, interaction and visual slice with deterministic tests for ${spec.project.name}.`,
      agent: "qa-reviewer",
      pageId: pages[0]?.pageId ?? "index",
      sectionId: "global",
      files: {
        owned: ["tests/utils/navigation.ts", "tests/utils/visual.ts", "tests/project/e2e/**"],
        readOnly: [
          "page-spec.json",
          "src/pages/**",
          "src/layouts/**",
          "src/static-data/**",
          "src/styles/global.css",
          "tests/project/visual/**",
        ],
      },
      acceptance: [
        `Every route in acceptance.routes has an e2e test: ${spec.acceptance.routes.join(", ")}.`,
        "Tests derive expected copy from src/static-data.",
        "Visual snapshots cover desktop, tablet and mobile for every section.",
        "npm run lint, typecheck, build, test:unit, test:integration, test:e2e and check:code-quality pass.",
      ],
      behaviors: [],
      skills: ["playwright-cli", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [foundationId, ...sectionTaskIds, seoId, ...(sanityId ? [sanityId] : [])],
      status: "pending",
    },
  });

  if (spec.project.siteType === "landing") {
    const croId = taskId(index, "cro-review");
    entries.push({
      pageId: pages[0]?.pageId ?? "index",
      sectionId: "global",
      task: {
        id: croId,
        title: `[${pages[0]?.pageId ?? "index"}] CRO review`,
        description: `Audit conversion hierarchy, CTA clarity, trust signals and mobile reading order for ${spec.project.name}.`,
        agent: "cro-auditor",
        pageId: pages[0]?.pageId ?? "index",
        sectionId: "global",
        files: {
          owned: [".workflow/cro-report.json"],
          readOnly: [
            "page-spec.json",
            "src/pages/**",
            "src/static-data/**",
            "src/components/sections/**",
            "src/styles/global.css",
          ],
        },
        acceptance: [
          "A written CRO audit covers hierarchy, CTA clarity, trust and mobile reading order.",
          "The audit is written to .workflow/cro-report.json without editing product files.",
        ],
        behaviors: [],
        skills: ["landing-page-conversion-audit"],
        quality: quality(),
        dependsOn: [qaId],
        status: "pending",
      },
    });
  }

  const raw: TasksFile = {
    changeId,
    tasks: entries.map((entry) => entry.task),
  };

  let tasks: TasksFile;
  try {
    tasks = TasksFileSchema.parse(raw);
  } catch (error) {
    throw new EngineFailureError({
      gate: "tasks",
      summary: `The deterministic task plan is invalid: ${error instanceof Error ? error.message : String(error)}`,
      cause: error,
    });
  }

  const issues = assertCoverage(spec, entries, tasks, spec.acceptance.routes);
  if (issues.length > 0) {
    throw new EngineFailureError({
      gate: "tasks",
      summary: `The deterministic task plan is incomplete:\n${issues.map((issue) => `- ${issue}`).join("\n")}`,
    });
  }

  return tasks;
}

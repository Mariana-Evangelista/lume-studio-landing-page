import { EngineFailureError } from "../failures/failure";
import { CANONICAL_INDEX_PAGE_ID } from "../normalizers/page-spec-v2";
import type { BehaviorOwners } from "./behavior-owners";
import type { DesignManifest } from "../schemas/design-manifest";
import type { PageSpecV2 } from "../schemas/page-spec-v2";
import { TasksFileSchema, type TasksFile, type WorkflowTask } from "../schemas/workflow-task";
import { auditorReportPath, GENERATED_OUTPUTS, isAuditorAgent } from "./task-scope";

const COMMON_QUALITY = [
  "No comments in product code.",
  "Use English semantic identifiers.",
  "Do not use px; use canonical Tailwind utilities or relative units.",
  "Keep src/styles/global.css as the only product CSS file. It may receive keyframes and motion rules, but never change its generated @theme tokens, @font-face rules or top-level imports.",
  "Import prototype media only from src/assets; never import, glob or reference prototype files at runtime.",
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
  "public/fonts/",
];

const SANITY_OWNED_PROTECTED_PATHS = new Set([
  "astro.config.mjs",
  "package.json",
  "package-lock.json",
  "README.md",
]);

const REMEDIATION_OWNED_PROTECTED_PATHS = new Set([
  "page-spec.json",
  "prototype/copy.json",
  "astro.config.mjs",
  "astro.config.ts",
]);

const ADAPTER_PACKAGES: Record<string, string> = {
  node: "@astrojs/node",
  vercel: "@astrojs/vercel",
  netlify: "@astrojs/netlify",
  cloudflare: "@astrojs/cloudflare",
};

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
  ...GENERATED_OUTPUTS,
];

const GENERATED_READ_ONLY = [
  ...GENERATED_OUTPUTS,
  "public/fonts/**",
  ".workflow/design-manifests/**",
  ".workflow/prototype-screenshots/**",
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
  if (pageId === CANONICAL_INDEX_PAGE_ID && normalized === "index") {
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
      pageId: CANONICAL_INDEX_PAGE_ID,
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

type BehaviorOwnerIndex = Map<string, string>;

export type TaskPlanOptions = {
  /** Design manifests keyed by page id, used to map behaviors to sections. */
  manifests?: Record<string, DesignManifest>;
  /** Explicit behavior owners resolved from the prototype markup. */
  behaviorOwners?: BehaviorOwners;
};

function normalizeSelector(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Maps behaviors to the section that owns the interaction. Explicit owners from
 * the prototype markup win; design manifest interactions are the fallback. The
 * section-id heuristic only applies when neither source knows the behavior.
 */
function buildBehaviorOwnerIndex(
  behaviors: PageSpecV2["behaviors"],
  options: TaskPlanOptions,
): BehaviorOwnerIndex {
  const owners: BehaviorOwnerIndex = new Map();

  for (const [behaviorId, owner] of Object.entries(options.behaviorOwners ?? {})) {
    owners.set(behaviorId, `${owner.pageId}:${owner.sectionId}`);
  }

  const manifests = options.manifests;
  if (!manifests) return owners;

  const interactions = Object.entries(manifests).flatMap(([pageId, manifest]) =>
    manifest.sections.flatMap((section) =>
      section.interactions.map((interaction) => ({
        pageId,
        sectionId: section.id,
        target: normalizeSelector(interaction.target),
      })),
    ),
  );

  for (const behavior of behaviors) {
    if (owners.has(behavior.id)) continue;

    const target = normalizeSelector(behavior.target);
    const match =
      interactions.find((entry) => entry.target === target) ??
      interactions.find((entry) => entry.target.includes(target) || target.includes(entry.target));
    if (match) owners.set(behavior.id, `${match.pageId}:${match.sectionId}`);
  }

  return owners;
}

function behaviorsForSection(
  spec: PageSpecV2,
  pageId: string,
  sectionId: string,
  owners: BehaviorOwnerIndex,
): string[] {
  return spec.behaviors
    .filter((behavior) => {
      const owner = owners.get(behavior.id);
      if (owner) return owner === `${pageId}:${sectionId}`;
      return sectionBehaviors([behavior], pageId, sectionId).length > 0;
    })
    .map((behavior) => behavior.id);
}

function sectionTaskName(page: PageTarget, sectionId: string, pageCount: number): string {
  return pageCount > 1 ? `${page.pageId}-${sectionId}` : sectionId;
}

function sectionOwnedFiles(page: PageTarget, sectionId: string, pageCount: number): string[] {
  const name = sectionTaskName(page, sectionId, pageCount);
  return [
    `src/components/sections/${sectionId}/**`,
    `src/assets/${sectionId}/**`,
    `tests/project/visual/${name}.spec.ts`,
    `tests/project/visual/${name}.spec.ts-snapshots/**`,
    "src/styles/global.css",
  ];
}

function sectionReadOnlyFiles(page: PageTarget): string[] {
  return [
    "page-spec.json",
    "prototype/**",
    `.workflow/design-manifests/${page.pageId}.json`,
    "src/layouts/**",
    "src/components/ui/**",
    "src/assets/shared/**",
    "src/static-data/**",
    pagePath(page.pageId, page.path),
    ...GENERATED_READ_ONLY,
  ];
}

function auditorReadOnlyFiles(page: PageTarget): string[] {
  return [
    "page-spec.json",
    "src/**",
    "tests/project/**",
    "public/**",
    pagePath(page.pageId, page.path),
    ...GENERATED_READ_ONLY,
  ];
}

function quality(): string[] {
  return [...COMMON_QUALITY];
}

function normalizePattern(pattern: string): string {
  return pattern.replace(/^\.\//, "");
}

function ownsPath(pattern: string, path: string): boolean {
  const normalized = normalizePattern(pattern);
  if (!normalized.endsWith("/**")) return normalized === path;
  return path.startsWith(normalized.slice(0, -2));
}

function isProtected(path: string): boolean {
  const normalized = normalizePattern(path);
  return (
    PROTECTED_PATHS.includes(normalized) ||
    PROTECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  );
}

function isGenerated(path: string): boolean {
  return (
    GENERATED_OUTPUTS.includes(path as (typeof GENERATED_OUTPUTS)[number]) ||
    path.startsWith("public/fonts/")
  );
}

function sectionTaskCounts(entries: TaskEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.sectionId === "global") continue;
    const key = `${entry.pageId}:${entry.sectionId}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function assertCoverage(
  spec: PageSpecV2,
  entries: TaskEntry[],
  tasks: TasksFile,
  routes: string[],
): string[] {
  const issues: string[] = [];
  const pages = pageTargets(spec);
  const pageIds = new Set(pages.map((page) => page.pageId));
  const sectionIdsByPage = new Map(
    pages.map((page) => [page.pageId, new Set(page.sections.map((section) => section.id))]),
  );
  const counts = sectionTaskCounts(entries);
  const coveredBehaviors = new Set(entries.flatMap((entry) => entry.task.behaviors));

  for (const page of pages) {
    if (page.pageId === "home") {
      issues.push(`Page "${page.pageId}" must use the canonical id "${CANONICAL_INDEX_PAGE_ID}".`);
    }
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
      const count = counts.get(`${page.pageId}:${section.id}`) ?? 0;
      if (count === 0) {
        issues.push(`Section "${page.pageId}:${section.id}" has no dedicated task.`);
      }
      if (count > 1) {
        issues.push(
          `Section "${page.pageId}:${section.id}" has ${count} tasks; exactly one is allowed.`,
        );
      }
    }
  }

  for (const entry of entries) {
    if (
      entry.sectionId !== "global" &&
      entry.pageId &&
      !sectionIdsByPage.get(entry.pageId)?.has(entry.sectionId)
    ) {
      issues.push(
        `Task "${entry.task.id}" references extra section "${entry.sectionId}" that is not in the PageSpec.`,
      );
    }
  }

  for (const behavior of spec.behaviors) {
    if (!coveredBehaviors.has(behavior.id)) {
      issues.push(`Behavior "${behavior.id}" is not assigned to a task.`);
    }
  }

  if (routes.length > 0 && !entries.some((entry) => entry.task.agent === "qa-reviewer")) {
    issues.push("Routes are declared but the plan has no qa-reviewer audit task.");
  }

  const architectureAudits = entries.filter(
    (entry) => entry.task.agent === "architecture-reviewer",
  );
  if (architectureAudits.length !== 1) {
    issues.push("The plan must contain exactly one architecture-reviewer task.");
  }

  for (const entry of entries) {
    const task = entry.task;
    if (isAuditorAgent(task.agent) && !task.reportOnly) {
      issues.push(`Auditor task "${task.id}" must be report-only.`);
    }
    if (task.reportOnly && !isAuditorAgent(task.agent)) {
      issues.push(`Task "${task.id}" is report-only but is not an auditor task.`);
    }
  }

  for (const entry of entries) {
    const task = entry.task;
    if (task.pageId && !pageIds.has(task.pageId)) {
      issues.push(`Task "${task.id}" references unknown page "${task.pageId}".`);
    }
    if (task.files.owned.length === 0) {
      issues.push(`Task "${task.id}" owns no files.`);
    }
    for (const owned of task.files.owned) {
      const allowedSanityConfig =
        task.agent === "sanity-integrator" && SANITY_OWNED_PROTECTED_PATHS.has(owned);
      const allowedRemediation =
        task.agent === "remediation-engineer" && REMEDIATION_OWNED_PROTECTED_PATHS.has(owned);
      const allowedPipelineReadme =
        task.id.includes("production-pipeline") && owned.replaceAll("\\", "/") === "README.md";
      if (
        isProtected(owned) &&
        !allowedSanityConfig &&
        !allowedRemediation &&
        !allowedPipelineReadme
      ) {
        issues.push(`Task "${task.id}" owns protected path "${owned}".`);
      }
      if (isGenerated(owned)) {
        issues.push(`Task "${task.id}" owns generated path "${owned}".`);
      }
    }
    if (isAuditorAgent(task.agent)) {
      const reportPath = auditorReportPath(task.agent);
      if (!reportPath || task.files.owned.length !== 1 || task.files.owned[0] !== reportPath) {
        issues.push(
          `Auditor task "${task.id}" must own only "${reportPath ?? ".workflow/report.json"}".`,
        );
      }
    }
    for (const generated of GENERATED_OUTPUTS) {
      if (!task.files.readOnly.some((pattern) => ownsPath(pattern, generated))) {
        issues.push(`Task "${task.id}" must list generated output "${generated}" as read-only.`);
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

  if (spec.integrations.sanity) {
    const text = entries
      .map((entry) =>
        [entry.task.id, entry.task.title, entry.task.description, ...entry.task.acceptance].join(
          "\n",
        ),
      )
      .join("\n");
    const adminTask = entries.find((entry) =>
      entry.task.files.owned.some((pattern) => pattern.includes("src/pages/admin")),
    );

    if (spec.acceptance.routes.includes("/admin")) {
      issues.push("/admin is a private route and must not be listed in acceptance.routes.");
    }
    if (!adminTask) {
      issues.push('Sanity is enabled but no task owns the mandatory "/admin" route.');
    } else {
      const acceptance = adminTask.task.acceptance.join("\n");
      if (!/\/admin/.test(acceptance)) {
        issues.push(`Task "${adminTask.task.id}" must explicitly require /admin.`);
      }
      if (!/studio/i.test(acceptance)) {
        issues.push(`Task "${adminTask.task.id}" must explicitly require the embedded Studio.`);
      }
      if (!/noindex/i.test(acceptance)) {
        issues.push(`Task "${adminTask.task.id}" must require noindex on /admin.`);
      }
    }
    if (!text.includes("resolvePreviewSiteContent")) {
      issues.push(
        "Sanity is enabled but no task wires the preview route through the preview-only resolver.",
      );
    }
  }

  return issues;
}

export function buildTaskPlan(
  spec: PageSpecV2,
  changeId: string,
  options: TaskPlanOptions = {},
): TasksFile {
  const pages = pageTargets(spec);
  const pageCount = pages.length;
  const entries: TaskEntry[] = [];
  let index = 1;
  const allSectionIds = pages.flatMap((page) => page.sections.map((section) => section.id));
  const mainPageId = pages[0]?.pageId ?? CANONICAL_INDEX_PAGE_ID;
  const behaviorOwners = buildBehaviorOwnerIndex(spec.behaviors, options);
  const sectionBehaviorIds = new Map<string, string[]>();
  for (const page of pages) {
    for (const section of page.sections) {
      sectionBehaviorIds.set(
        `${page.pageId}:${section.id}`,
        behaviorsForSection(spec, page.pageId, section.id, behaviorOwners),
      );
    }
  }
  const assignedBehaviors = new Set([...sectionBehaviorIds.values()].flat());
  const globalBehaviors = spec.behaviors
    .filter((behavior) => !assignedBehaviors.has(behavior.id))
    .map((behavior) => behavior.id);

  const foundationId = taskId(index, "foundation");
  index += 1;

  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: foundationId,
      title: `[${mainPageId}] Foundation: layout, global tokens and copy module`,
      description: `Create the Astro layout, global theme tokens, static-data copy module and page shells for ${spec.project.name}. Render one placeholder per section; the section tasks implement the section bodies.`,
      agent: "astro-builder",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: [
          "src/layouts/**",
          "src/pages/**",
          "src/static-data/types.ts",
          "src/static-data/index.ts",
          "src/components/seo/**",
          "src/components/sections/**",
          "src/components/ui/**",
          "src/assets/**",
          "tests/project/fixtures/**",
          "src/styles/global.css",
        ],
        readOnly: ["page-spec.json", "prototype/**", ...GENERATED_READ_ONLY],
      },
      acceptance: [
        "The project builds with npm run build.",
        `Page shells render one placeholder per section in PageSpec order: ${allSectionIds.join(", ")}.`,
        "Section bodies are implemented by their own tasks; this task only creates the shell, the copy resolution and the reusable primitives.",
        "Visible copy resolves from src/static-data for every copyKey.",
        "Section components receive resolved copy through typed props; section scripts do not import siteContent directly, so a later Sanity task can resolve content at the page boundary.",
        "Every visible animation declared in the design manifest is implemented with a prefers-reduced-motion fallback and the content stays visible without JavaScript.",
        "CtaLink in src/components/ui is the canonical CTA and renders data-cta; CTA labels come from src/static-data and only destinations may be editable later.",
        "Only CTAs evidenced by the prototype are rendered; sections without a prototype CTA render no CtaLink.",
        "Every absolute external http(s) link opens in a new tab with rel=noopener noreferrer and an accessible new-tab hint.",
        "Global theme tokens, copy and fonts are generated by the engine with the sanctioned materializers before this task starts; never run or edit the materializers. You may edit src/styles/global.css to add keyframes, animation utilities, base defaults and motion rules, but never change the generated @theme tokens, @font-face rules or top-level imports; do not edit src/config/site.ts or src/static-data/pages.ts directly.",
        "Reusable primitives live in src/components/ui and shared brand assets in src/assets/shared.",
        "All prototype media is copied into src/assets/<section>/ or src/assets/shared/ by the engine before implementation; product code imports those local files and never globs or references prototype assets at runtime.",
        "Fonts declared in PageSpec designReference.fonts are installed under public/fonts and @font-face rules are written to src/styles/global.css by the engine before the task starts.",
        "SEO head renders title and description from the PageSpec.",
        "OG image, icons, robots, sitemap and 404 belong to the SEO task; do not report them as missing spec.",
        "npm run check:code-quality passes for the touched files.",
      ],
      behaviors: globalBehaviors,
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
      const behaviors = sectionBehaviorIds.get(`${page.pageId}:${section.id}`) ?? [];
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
            "Reusable UI is imported from src/components/ui instead of duplicated.",
            `Section-only media lives in src/assets/${section.id}; shared media lives in src/assets/shared.`,
            "Desktop, tablet and mobile visual snapshots are committed.",
            "The section is covered by the page e2e route test.",
            "Every animation declared in the design manifest for this section is implemented, including reduced-motion and no-JavaScript fallbacks.",
            "Only the CTAs present in this section's design-manifest inventory are rendered; never synthesize a CTA that the prototype does not show.",
            "CTA labels are fixed in code and only the destination is editable; CtaLink renders data-cta so check:cta can compare the built section with the design manifest.",
            "Every absolute external http(s) link in this section opens in a new tab with rel=noopener noreferrer and an accessible hint.",
            "CtaLink renders data-cta and npm run check:cta passes for this section.",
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
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: seoId,
      title: `[${mainPageId}] SEO, assets and 404 implementation`,
      description: `Implement metadata, sitemap, robots, manifest, composed app icons and the localized 404 page for ${spec.project.name}. Keep the provided favicon.ico, favicon.svg and og.png unchanged.`,
      agent: "astro-builder",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: [
          "src/pages/404.astro",
          "src/pages/robots.txt.ts",
          "src/pages/sitemap.xml.ts",
          "src/pages/site.webmanifest.ts",
          "src/components/seo/StructuredMeta.astro",
          "public/apple-touch-icon.png",
          "public/icon-192.png",
          "public/icon-512.png",
          "public/site.webmanifest",
          "tests/project/seo.spec.ts",
        ],
        readOnly: [
          "page-spec.json",
          "public/favicon.ico",
          "public/favicon.svg",
          "public/og.png",
          "src/components/seo/SeoHead.astro",
          "src/layouts/**",
          "src/static-data/**",
          ...GENERATED_READ_ONLY,
        ],
      },
      acceptance: [
        "SEO title, description, canonical and robots match the PageSpec.",
        "Sitemap and robots output every indexable route.",
        "The 404 page uses noindex,follow and localized copy.",
        "Manifest and composed app icons are present; provided favicon.ico, favicon.svg and og.png are unchanged.",
        "tests/project/seo.spec.ts passes.",
        "npm run build, npm run check:brand-assets and npm run check:security pass.",
      ],
      behaviors: [],
      skills: ["seo-audit", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [foundationId],
      status: "pending",
    },
  });

  let sanityFoundationId: string | undefined;
  let sanityPreviewId: string | undefined;
  let sanityOverridesId: string | undefined;
  let sanityCopyPromotionId: string | undefined;
  let sanityAdminId: string | undefined;
  if (spec.integrations.sanity) {
    const previewEnabled = (spec.integrations.sanity.preview?.mode ?? "on-demand") !== "off";
    const videoEnabled = spec.integrations.sanity.media?.video === true;
    const autoPublish = (spec.integrations.sanity.publish?.mode ?? "manual") === "auto";
    const adapter = spec.deployment.adapter;
    const adapterPackage = adapter ? ADAPTER_PACKAGES[adapter] : undefined;

    sanityFoundationId = taskId(index, "sanity-foundation");
    index += 1;
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: sanityFoundationId,
        title: `[${mainPageId}] Sanity foundation: dependencies and deployment adapter`,
        description: `Install the Sanity packages and the deployment adapter, then register the adapter for ${spec.project.name}.`,
        agent: "sanity-integrator",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: ["package.json", "package-lock.json", "astro.config.mjs"],
          readOnly: ["page-spec.json", "docs/sanity-preview.md", ...GENERATED_READ_ONLY],
        },
        acceptance: [
          "package.json declares @sanity/client and @sanity/astro 4.1.2 or newer, which provides the in-place preview refresh strategy.",
          ...(previewEnabled
            ? [
                "package.json declares @sanity/preview-url-secret for Studio-minted preview secrets, @sanity/visual-editing for the preview overlay and @vercel/stega for stega-safe copy handling.",
              ]
            : []),
          "astro.config.mjs resolves the Sanity project id and dataset from PUBLIC_SANITY_PROJECT_ID/PUBLIC_SANITY_DATASET or SANITY_PROJECT_ID/SANITY_DATASET, with the PageSpec datasets as the documented fallback; it never passes a hardcoded dataset to @sanity/astro.",
          "src/sanity/config.ts is the single source for the project id, dataset and api version defaults; astro.config.mjs imports it instead of duplicating literals.",
          "astro.config.mjs loads .env with process.loadEnvFile() (no dotenv) before resolving the Sanity integration, so the embedded Studio and the build agree in development and production.",
          ...(adapter && adapterPackage
            ? [
                `package.json declares ${adapterPackage} for the ${adapter} deployment adapter.`,
                `astro.config.mjs registers ${adapterPackage} as the deployment adapter while output stays "static".`,
              ]
            : []),
          "No preview or Studio route is created by this task; it only prepares dependencies and the adapter.",
          "npm run build passes with the configured adapter.",
          "npm run check:routes passes.",
        ],
        behaviors: [],
        skills: ["astro-production", "frontend-design"],
        quality: quality(),
        dependsOn: [foundationId],
        status: "pending",
      },
    });

    sanityPreviewId = taskId(index, "sanity-preview");
    index += 1;
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: sanityPreviewId,
        title: `[${mainPageId}] Sanity preview`,
        description: `Wire the preview-only Sanity resolver and allowlist for ${spec.project.name}; public pages stay on src/static-data.`,
        agent: "sanity-integrator",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: [
            "src/sanity/*.ts",
            "src/sanity/preview/**",
            "src/pages/preview/**",
            "src/components/ui/SiteImage.astro",
            "tests/project/sanity-resolver.spec.ts",
            ...(previewEnabled ? ["tests/project/sanity-preview.spec.ts"] : []),
          ],
          readOnly: [
            "page-spec.json",
            "docs/sanity-preview.md",
            "src/static-data/**",
            "src/layouts/**",
            "src/pages/**",
            ...GENERATED_READ_ONLY,
          ],
        },
        acceptance: [
          "Public copy follows integrations.sanity.publicContent; with publicContent code, public pages read src/static-data and the committed media, and no component queries Sanity directly.",
          "A single server env loader reads .env in both astro dev and astro build; the read token and preview secret go through it, because Astro populates process.env only during a build.",
          "src/sanity/config.ts resolves the project id and dataset from PUBLIC_SANITY_PROJECT_ID/PUBLIC_SANITY_DATASET or SANITY_PROJECT_ID/SANITY_DATASET, with the PageSpec datasets as fallback, and the Studio, preview and public build share it.",
          "The preview dataset is develop in development and production only when SANITY_ENV or SANITY_DATASET selects production; the two datasets never share content.",
          "The preview route resolves drafts or the published perspective through resolvePreviewSiteContent() from a preview-scoped cookie and stays noindex, no-store and dynamic.",
          "The resolver reads every section document by _id <pageId>.<sectionId> and composes them instead of reading one singleton document.",
          "Managed media is resolved from the committed manifest with a code-asset fallback; resolveSiteContent is only used for the opt-in published copy mode.",
          "Sanity values are server-only and validated against the allowlist; missing or invalid values fall back to static-data copy.",
          "A missing document outside preview stays silent; a failed preview request logs a server-side warning.",
          "Section components receive content through typed props and never query Sanity directly.",
          "No Sanity token or secret reaches client JavaScript, and the public build needs no read token.",
          ...(spec.integrations.sanity.publicContent === "published"
            ? [
                "When publicContent is published, public pages read the composed published section documents through resolveSiteContent() with a static-data fallback.",
              ]
            : []),
          ...(previewEnabled
            ? [
                "The preview route resolves drafts or the published perspective through resolvePreviewSiteContent() from a preview-scoped cookie and stays noindex and no-store.",
                "The preview follows the Presentation perspective: onPerspectiveChange persists drafts or published in a preview-scoped cookie, the route and the media endpoint read it, and switching reloads the preview once so published never shows draft content.",
                "Internal anchor links in the preview scroll without changing the URL or reloading: a preview-only history adapter publishes pathname and search without the hash, and a preview-only click handler prevents default for hash links.",
                "Preview image overrides update live: SiteImage marks preview images with data-preview-media-slot, preview media URLs carry the asset ref and the section revision, the preview media endpoint serves the document ref while honoring the requested ref when the client revision matches, and a preview-only usePresentationQuery component updates src and alt as drafts change; a saved or discarded draft re-fetches the image, a preview-only draft watch polls the section draft ids and reloads when a draft disappears so discarding or publishing reverts the preview even when Presentation drops the refresh, and in the published perspective the preview reloads once when a section revision changes so a publish updates text and images automatically.",
                "The preview route composes the page from one section document per section, not from a single siteContent document.",
                "The preview route mounts the visual editing overlay client-only and the preview client enables stega, so the Studio overlay connects without console errors.",
                "The preview overlay uses the @sanity/astro in-place refresh strategy: after an autosave it morphs fresh preview HTML into the live DOM and patches stega text from the document stream, so the page never reloads and the scroll position survives.",
                "The preview keeps reveal and drift state across an in-place refresh: the morph strips is-revealed and is-drifted, so a preview-only observer restores those classes and reveals inserted nodes (data-reveal and data-drift) without a reload; the public site never imports it.",
                "Preview text validation and layout transformations clean stega with @vercel/stega before measuring, comparing or splitting a string, then render the encoded suffix intact so every preview field decodes without console errors.",
                "Every editable non-text field renders data-sanity built with createDataAttribute (document id, section type and field path); CTA destinations, pricing plan destinations and images open the section document in Presentation.",
                "Visible titles, class formats, instructor names, pricing plans and other general content are explicit editable fields; texts is design evidence only and never defines visible copy.",
                "CTA labels and internal navigation links stay fixed in code; images appear in the Studio only when PageSpec media declares editable true.",
                "astro.config.mjs pre-bundles @sanity/visual-editing/react and react/compiler-runtime in vite.optimizeDeps.include, so astro dev does not re-optimize late and load a second React copy that breaks the overlay with an invalid hook call.",
                "The preview enable route validates the Studio-minted sanity.previewUrlSecret with validatePreviewUrl and the read client; SANITY_PREVIEW_SECRET only signs the session cookie.",
                "The preview cookie sets Secure only on HTTPS so localhost HTTP works.",
                "tests/project/sanity-preview.spec.ts covers a valid Studio secret, an invalid secret, the production origin, HTTP/HTTPS cookies, the in-place preview refresh strategy, the perspective cookie mapping and the absence of preview editing on public pages.",
              ]
            : []),
          "tests/project/sanity-resolver.spec.ts passes.",
          "npm run build and npm run check:imports pass.",
        ],
        behaviors: [],
        skills: ["astro-production", "building-components", "frontend-design", "seo-audit"],
        quality: quality(),
        dependsOn: [foundationId, seoId, sanityFoundationId],
        status: "pending",
      },
    });

    sanityOverridesId = taskId(index, "sanity-overrides");
    index += 1;
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: sanityOverridesId,
        title: `[${mainPageId}] Sanity media overrides`,
        description: `Register every overridable media slot, seed the default WebP images into Sanity and wire committed media, alt and preview overrides for ${spec.project.name}.`,
        agent: "sanity-integrator",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: [
            "src/images/**",
            "src/sanity/cli/**",
            "src/sanity/preview/media.ts",
            "src/pages/preview/**",
            "src/assets/sanity/**",
            "src/components/ui/SiteImage.astro",
            "src/components/sections/**",
            "tests/project/media.spec.ts",
            "tests/project/sanity-media-sync.spec.ts",
            "package.json",
            "package-lock.json",
            ...(videoEnabled ? ["src/components/ui/SiteVideo.astro"] : []),
          ],
          readOnly: [
            "page-spec.json",
            "docs/sanity-media.md",
            "docs/sanity-preview.md",
            "astro.config.mjs",
            ".gitignore",
            "src/assets/**",
            "src/static-data/**",
            "src/sanity/**",
            ...GENERATED_READ_ONLY,
          ],
        },
        acceptance: [
          "src/images/registry.ts lists only PageSpec media entries with editable true, with a stable id, the matching section document field, page scope, default source path under src/assets/sanity/defaults/<page>/<section>/, baseline alt, decorative flag, display width/height and kind; entries with editable false stay in src/assets/<section>/ and are absent from the registry and Studio schema.",
          "assets:sync maps every PageSpec media prototype path to its declared source: editable true goes to src/assets/sanity/defaults/<page>/<section>/, editable false stays in src/assets/<section>/ or src/assets/shared/, SVG stays code-only, and no raster appears outside src/assets/sanity unless it is declared editable false.",
          "The Studio schema derives image and alt fields only from editable registry entries; content slots require a 1-160 character alt without HTML, decorative slots require an empty alt, and the seed never duplicates slot names.",
          "The seed writes one section document per page section with _id <pageId>.<sectionId> and a dedicated schema type, copies existing media _ref and alt, seeds only editable fields, gives every object array item a stable _key, and removes the obsolete siteContent document instead of preserving stale fields.",
          "The seed deletes the draft counterpart of every seeded or removed section document so the Studio drafts perspective matches the published baseline.",
          "The copy promotion reads every section document for every page, composes the same pages/sections shape as src/static-data and applies CTA destinations and contact values without editing labels; it never reads a single siteContent document.",
          "The CLI loads .env through process.loadEnvFile() (no dotenv) and uses the dataset selected by SANITY_DATASET/PUBLIC_SANITY_DATASET.",
          "The seed never uploads SVG and uploads video only when integrations.sanity.media.video is true, as MP4/H.264 up to 50 MB.",
          "package.json exposes sanity:media to promote the published image slots as one WebP per slot into committed src/assets/sanity/overrides/<page>/<section>/, write src/images/sanity-manifest.json, replace only the overrides folder atomically, remove stale overrides and empty directories, keep src/assets/sanity/defaults untouched, and keep the previous state when a download or validation fails.",
          "package.json exposes sanity:media:check to validate defaults for every registry slot and the overrides manifest/files offline, including missing files, orphan files, unknown manifest version, slots outside the registry, SVG/JPG/PNG, staging/backup leftovers, disabled video and invalid alt.",
          "sanity:media never runs in prebuild, predev, build or deploy; the public build needs no Sanity token and no network for media.",
          "src/assets/sanity/defaults and src/assets/sanity/overrides are committed and removed from .gitignore; staging and backup directories are ignored; src/images/sanity-manifest.json is versioned and starts with version 1 and no slots.",
          "Media promotion writes staging and backup at the repository root, outside src and ignored by Vite and git, so Windows can rename them while astro dev is running.",
          "Media promotion retries EPERM, EBUSY, EACCES and ENOTEMPTY with backoff and reports a friendly media_locked failure when the overrides remain in use.",
          "In development the optimized image URL carries the promoted asset revision and the /_image endpoint responds with Cache-Control no-store, so a replaced image appears on a normal reload instead of staying cached; production keeps content-hashed filenames and immutable caching.",
          "SiteImage resolves the override manifest first and falls back to the imported default from src/assets/sanity/defaults, uses the manifest alt, accepts typed preview overrides, supports decorative slots, renders width/height/srcset/loading/decoding and never imports Sanity or a CDN URL.",
          ...(videoEnabled
            ? [
                "SiteVideo resolves the committed video first and falls back to the code MP4; the poster is an image slot and the public page keeps media-src 'self'.",
              ]
            : ["Video stays code-only because integrations.sanity.media.video is false."]),
          "src/sanity/preview/media.ts resolves drafts and the draft alt, validates limits and passes typed overrides to SiteImage; /preview sets its own CSP with cdn.sanity.io while public pages keep img-src 'self' data: and media-src 'self'.",
          "Section components use SiteImage for raster images and keep SVG imports direct; no component references /prototype or a Sanity CDN URL.",
          "assets:sync never writes src/assets/sanity, and sanity:assets:orphans/prune only clean Sanity storage; neither runs during a build or deploy.",
          "npm run build works without SANITY_* and without network; npm run check:media, tests/project/media.spec.ts, tests/project/sanity-media-sync.spec.ts and check:eject-ready pass.",
        ],
        behaviors: [],
        skills: ["astro-production", "sanity-best-practices", "building-components"],
        quality: quality(),
        dependsOn: [foundationId, sanityPreviewId],
        status: "pending",
      },
    });

    sanityCopyPromotionId = taskId(index, "sanity-copy-promotion");
    index += 1;
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: sanityCopyPromotionId,
        title: `[${mainPageId}] Sanity content promotion`,
        description: `Promote approved Sanity copy into src/static-data and combine copy and media promotion for ${spec.project.name}.`,
        agent: "sanity-integrator",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: [
            "src/sanity/cli/**",
            "package.json",
            "package-lock.json",
            "tests/project/sanity-copy-promotion.spec.ts",
          ],
          readOnly: [
            "page-spec.json",
            "docs/sanity-preview.md",
            "docs/sanity-media.md",
            "src/static-data/**",
            "src/images/**",
            "src/assets/sanity/**",
            "src/sanity/**",
            ...GENERATED_READ_ONLY,
          ],
        },
        acceptance: [
          "package.json exposes sanity:copy:pull, sanity:copy:check, sanity:content:pull and sanity:content:check.",
          ...(autoPublish
            ? [
                "package.json exposes sanity:publish:test and sanity:deploy:status; src/sanity/cli/publish-test.ts and src/sanity/cli/deploy-status.ts exist.",
                "sanity:publish:test promotes the published content on the development dataset and runs media check, typecheck, build and behavior e2e without commit or deploy.",
                "The development publish action publishes the document before it calls the relay, so sanity:publish:test always tests the content the editor just published.",
                "sanity:publish:test records mode, step, progress and steps[] before and after each stage, uses process.execPath with npm_execpath so Windows never spawns a .cmd directly, and runs e2e against its own production preview instead of the Astro dev server.",
                "sanity:deploy:status writes the deploymentStatus document with status, rev, mode, step, progress, steps, deploy URL, run URL, failureReason, failureCode and failureDetail.",
                "The Studio status summary uses colored Sanity UI badges/icons for queued, running, passed, failed and disabled, and shows a friendly failure reason with technical detail.",
              ]
            : []),
          "sanity:copy:pull reads every section document for every page, validates against SANITY_ALLOWLIST, reuses applyPageOverrides on the composed page and writes every page in src/static-data/site-content.ts without reading prototype/, page-spec.json, scripts/ or the engine.",
          "The section documents use _id <pageId>.<sectionId> and a dedicated schema type; a landing has only page index and a multi-page site has one document per section of every PageSpec page.",
          "The promotion preserves meta, notFound, pageTitle, metaDescription, hrefs, link structure and every field Sanity does not own, for every page.",
          "The promotion is atomic, supports --dry-run and --check, refuses to run when prototype/copy.json exists unless --force, reports fields that fell back and fails with --strict when any did.",
          "sanity:content:pull prepares copy and media before writing, commits both with backups and rolls back on failure; sanity:content:check reports copy drift plus the offline media check.",
          "src/sanity/cli/** is product code, imports only product modules and survives engine:eject; it never imports src/engine, src/mastra, scripts/**, page-spec*, prototype/**, .workflow, openspec or data.",
          "sanity:copy:check fails explicitly without a read token; sanity:media:check keeps working offline.",
          "No promotion command runs in prebuild, predev, build or deploy, and the public build never calls Sanity.",
          "tests/project/sanity-copy-promotion.spec.ts covers preview parity, preservation of non-owned fields, dry-run, idempotency, fallback reporting and transaction rollback.",
          "npm run build, npm run check:imports and npm run check:eject-ready pass.",
        ],
        behaviors: [],
        skills: ["astro-production", "sanity-best-practices"],
        quality: quality(),
        dependsOn: [foundationId, sanityPreviewId, sanityOverridesId],
        status: "pending",
      },
    });

    sanityAdminId = taskId(index, "sanity-admin-studio");
    index += 1;
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: sanityAdminId,
        title: `[${mainPageId}] Sanity Studio at /admin`,
        description: `Add the embedded Sanity Studio and its private editorial route for ${spec.project.name}.`,
        agent: "sanity-integrator",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: [
            "sanity.config.ts",
            "sanity.cli.ts",
            "sanity.studio.css",
            "src/sanity/studio/**",
            "src/pages/admin/**",
            "public/_headers",
            "astro.config.mjs",
            "tests/project/e2e/admin.spec.ts",
          ],
          readOnly: [
            "page-spec.json",
            "docs/sanity-preview.md",
            "docs/sanity-media.md",
            "src/images/**",
            "src/static-data/**",
            "src/layouts/**",
            "src/pages/index.astro",
            "package.json",
            ...GENERATED_READ_ONLY,
          ],
        },
        acceptance: [
          "Sanity is enabled, so /admin is mandatory regardless of preview.mode.",
          "astro.config.mjs registers @sanity/astro with studioRouterHistory hash and studioBasePath /admin.",
          "The embedded Studio uses @sanity/astro in hash mode with studioBasePath /admin.",
          'The Studio mounts with client:only="react" so it renders only in the browser and needs no hydration guard.',
          "The Studio schema includes the allowlisted supporting image fields with alt text and validates the content alt length and decorative empty alt.",
          "The Studio reads the project id and dataset from PUBLIC_SANITY_PROJECT_ID/PUBLIC_SANITY_DATASET or SANITY_* through src/sanity/config.ts; no dataset literal is hardcoded in sanity.config.ts or astro.config.mjs.",
          "The Studio schema imports every media field from src/images/registry.ts and adds video fields only when integrations.sanity.media.video is true; videos are MP4/H.264 up to 50 MB.",
          "The project owns /admin: the Studio route injected by @sanity/astro is suppressed so a single static route exists.",
          "The Studio structure groups one folder per PageSpec page and one dedicated schema type per section, with _id <pageId>.<sectionId>; no single siteContent mega-document remains.",
          "Each section schema renders only that section's editable fields at the document root, with no content wrapper, no hidden pageId/sectionId fields and a human document title and page subtitle.",
          "Every editable field validates inline like the alt field: required/min/max with explicit English messages for HTML, contact formats, amount and period formats, array counts and the pricing links/plans relationship; arrays use min/max equal to the baseline counts and every media slot requires its asset.",
          "CTA labels and navigation labels are fixed in code; only CTA destinations are editable, and sections without a prototype CTA expose no CTA field.",
          "Contact values are explicit editable fields with their own href, never label-based lookups into a navigation array.",
          "The left menu labels the deployment status document 'Deploy status' and the schema title is 'Deploy status'.",
          "The Studio document is seeded from src/static-data with initialValue, one section document per section and an import action that applies the copy to the published document and, when a draft exists, creates or replaces the draft too, even before it is persisted, so both stay synchronized.",
          "The top create-new control is hidden and document creation is blocked with document.singletons and newDocumentOptions for every section type and the deployment status document.",
          "A Publish status tool is registered last in tools, polls deploymentStatus, shows live steps and stays available after closing the publish dialog or switching tools.",
          "The Publish status tool renders its refresh control as a Sanity UI button with an icon and spacing that separates it from the status summary.",
          "Document actions delete, unpublish, unpublishVersion and duplicate are filtered; discardChanges remains available with its confirmation.",
          "sanity.studio.css at the repository root hides the create button, shows a pointer cursor on enabled Studio buttons, and is imported only by /admin; public pages keep src/styles/global.css as their only stylesheet.",
          "sanity.config.ts disables Content Releases, scheduled drafts and scheduled publishing when integrations.sanity.releases is false, so the Releases tool, the release menu on documents and the schedule actions are absent; the drafts and published perspectives remain.",
          "The alt field compares the current asset ref with src/images/sanity-manifest.json and shows the English message under Alt text until the alt changes.",
          "On localhost the built-in publish action is replaced by a development publish action that publishes the document in the development dataset, calls the local relay and shows the live deployment steps; production keeps the built-in publish and the webhook.",
          "The development publish action surfaces validation, relay and status errors with a friendly message and avoids deprecated callbacks.",
          "The built /admin route mounts the Studio, renders noindex and is prerendered.",
          "/admin is absent from sitemap.xml and is never linked from a public page.",
          "public/_headers sets Cache-Control: no-store and X-Robots-Tag: noindex for /admin.",
          "The /admin CSP allows the Sanity API, CDN assets and Studio inline styles; public pages stay strict.",
          "npm run check:integrations, npm run check:security and tests/project/e2e/admin.spec.ts pass.",
        ],
        behaviors: [],
        skills: ["astro-production", "building-components", "frontend-design", "seo-audit"],
        quality: quality(),
        dependsOn: [
          foundationId,
          seoId,
          sanityFoundationId,
          sanityPreviewId,
          sanityOverridesId,
          sanityCopyPromotionId,
        ],
        status: "pending",
      },
    });
  }

  const e2eId = taskId(index, "e2e-and-gates");
  index += 1;
  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: e2eId,
      title: `[${mainPageId}] End-to-end tests and gates implementation`,
      description: `Implement shared Playwright helpers and route coverage for every acceptance route of ${spec.project.name}.`,
      agent: "astro-builder",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: ["tests/utils/navigation.ts", "tests/utils/visual.ts", "tests/project/e2e/**"],
        readOnly: [
          "page-spec.json",
          "src/pages/**",
          "src/layouts/**",
          "src/static-data/**",
          "tests/project/visual/**",
          ...GENERATED_READ_ONLY,
        ],
      },
      acceptance: [
        `Every route in acceptance.routes has an e2e test: ${spec.acceptance.routes.join(", ")}.`,
        "Tests derive expected copy from src/static-data.",
        "Visual snapshots cover desktop, tablet and mobile for every section.",
        "Visual baselines match the CI platform: the Ubuntu quality job compares the -linux snapshots while local Windows uses -win32, so the project commits both sets or runs the visual job on the platform of the baselines.",
        "E2E tests cover animation behavior with reduced-motion and no-JavaScript fallbacks.",
        "E2E tests verify that every absolute external link opens in a new tab with rel=noopener noreferrer and an accessible hint.",
        "E2E covers /admin without console errors or CSP violations and /preview without a cookie returning 404 with no-store.",
        "npm run lint, typecheck, build, test:unit, test:integration, test:e2e and check:code-quality pass.",
      ],
      behaviors: [],
      skills: ["playwright-cli", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [
        foundationId,
        ...sectionTaskIds,
        seoId,
        ...(sanityPreviewId ? [sanityPreviewId] : []),
        ...(sanityAdminId ? [sanityAdminId] : []),
      ],
      status: "pending",
    },
  });

  const architectureRefactorId = taskId(index, "architecture-refactor");
  index += 1;
  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: architectureRefactorId,
      title: `[${mainPageId}] Architecture and reuse refactor`,
      description: `Review and refactor duplicated UI, cross-section imports and misplaced assets or scripts for ${spec.project.name} without changing content, routes, SEO, behavior or visual design.`,
      agent: "astro-builder",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: ["src/components/**", "src/assets/**"],
        readOnly: [
          "page-spec.json",
          "prototype/**",
          "src/layouts/**",
          "src/pages/**",
          "src/static-data/**",
          "src/config/**",
          "src/styles/**",
          "tests/project/**",
          "public/**",
          pagePath(pages[0]!.pageId, pages[0]!.path),
          ...GENERATED_READ_ONLY,
        ],
      },
      acceptance: [
        "Review reuse and architecture before editing: CTA duplication, shared UI, cross-section imports, asset and script placement, and dead code.",
        "Refactor only the issues found; keep existing behavior and markup responsibilities intact.",
        "Do not change copy, routes, SEO, interactions or visual design; visual baselines stay unchanged.",
        "npm run lint, typecheck, build, test:unit, test:integration, test:e2e and check:code-quality pass.",
        "If no refactor is needed, complete without producing a pull request.",
      ],
      behaviors: [],
      skills: ["building-components", "astro-production", "frontend-design"],
      quality: quality(),
      dependsOn: [e2eId],
      allowEmpty: true,
      status: "pending",
    },
  });

  const architectureAuditId = taskId(index, "architecture-audit");
  index += 1;
  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: architectureAuditId,
      title: `[${mainPageId}] Architecture audit`,
      description: `Audit component reuse, section boundaries, asset placement and script ownership for ${spec.project.name}.`,
      agent: "architecture-reviewer",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: [".workflow/architecture-report.json"],
        readOnly: auditorReadOnlyFiles(pages[0]!),
      },
      acceptance: [
        "Review CTA reuse and src/components/ui variants, cross-section imports, asset placement, section scripts, copy/layout/behavior separation and dead code.",
        "Findings include file, line when applicable, evidence, recommendation, severity and risk.",
        "Write .workflow/architecture-report.json; findings are advisory and resolved by the final remediation, and no product file is edited.",
      ],
      behaviors: [],
      skills: ["building-components", "astro-production", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [architectureRefactorId],
      reportOnly: true,
      status: "pending",
    },
  });

  const seoAuditId = taskId(index, "seo-audit");
  index += 1;
  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: seoAuditId,
      title: `[${mainPageId}] SEO audit`,
      description: `Audit the built SEO surface and report findings for ${spec.project.name}.`,
      agent: "seo-auditor",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: [".workflow/seo-report.json"],
        readOnly: auditorReadOnlyFiles(pages[0]!),
      },
      acceptance: [
        "Metadata, canonical, robots, hreflang, Open Graph, Twitter card, JSON-LD, sitemap, robots.txt, manifest and icons are audited against the PageSpec.",
        "Findings are written to .workflow/seo-report.json with path, code, message and severity.",
        "Findings are advisory and resolved by the final remediation; no product file, test or configuration is edited by the audit.",
      ],
      behaviors: [],
      skills: ["seo-audit", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [architectureAuditId],
      reportOnly: true,
      status: "pending",
    },
  });

  const qaAuditId = taskId(index, "qa-audit");
  index += 1;
  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: qaAuditId,
      title: `[${mainPageId}] QA audit`,
      description: `Audit accessibility, Playwright route coverage and visual stability for ${spec.project.name}.`,
      agent: "qa-reviewer",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: [".workflow/qa-report.json"],
        readOnly: auditorReadOnlyFiles(pages[0]!),
      },
      acceptance: [
        "Every route in acceptance.routes has an e2e test that covers the section order from the PageSpec.",
        "Visual coverage exists for desktop, tablet and mobile.",
        "Accessibility findings include the selector, viewport, expected and actual result.",
        "Findings are written to .workflow/qa-report.json, are advisory and are resolved by the final remediation; no product file is edited.",
      ],
      behaviors: [],
      skills: ["playwright-cli", "web-design-guidelines"],
      quality: quality(),
      dependsOn: [e2eId],
      reportOnly: true,
      status: "pending",
    },
  });

  let lastAuditId = qaAuditId;

  if (spec.project.siteType === "landing") {
    const croId = taskId(index, "cro-audit");
    index += 1;
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: croId,
        title: `[${mainPageId}] CRO audit`,
        description: `Audit conversion hierarchy, CTA clarity, trust signals and mobile reading order for ${spec.project.name}.`,
        agent: "cro-auditor",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: [".workflow/cro-report.json"],
          readOnly: auditorReadOnlyFiles(pages[0]!),
        },
        acceptance: [
          "A written CRO audit covers hierarchy, CTA clarity, trust and mobile reading order.",
          "The audit is written to .workflow/cro-report.json without editing product files.",
          "Findings are advisory and resolved by the final remediation.",
        ],
        behaviors: [],
        skills: ["landing-page-conversion-audit"],
        quality: quality(),
        dependsOn: [qaAuditId],
        reportOnly: true,
        status: "pending",
      },
    });
    lastAuditId = croId;
  }

  const remediationId = taskId(index, "remediation");
  index += 1;
  entries.push({
    pageId: mainPageId,
    sectionId: "global",
    task: {
      id: remediationId,
      title: `[${mainPageId}] Audit remediation`,
      description: `Fix every audit finding for ${spec.project.name}, including copy and PageSpec findings, without changing engine or workflow code.`,
      agent: "remediation-engineer",
      pageId: mainPageId,
      sectionId: "global",
      files: {
        owned: [
          ...(spec.integrations.sanity
            ? ["src/sanity/**", "sanity.config.ts", "sanity.cli.ts"]
            : []),
          "astro.config.mjs",
          "astro.config.ts",
          "src/components/**",
          "src/layouts/**",
          "src/pages/**",
          "src/assets/**",
          "src/scripts/**",
          "src/i18n/**",
          "src/styles/global.css",
          "src/static-data/types.ts",
          "src/static-data/index.ts",
          "tests/project/**",
          "tests/utils/**",
          "public/**",
          "prototype/copy.json",
          "page-spec.json",
        ],
        readOnly: [
          "page-spec.schema.json",
          "prototype/index.html",
          "prototype/styles.css",
          "prototype/app.js",
          "prototype/assets/**",
          "prototype/screenshots/**",
          "prototype/design-report.json",
          "src/static-data/site-content.ts",
          "src/static-data/pages.ts",
          "src/config/**",
          "src/engine/**",
          "src/mastra/**",
          "scripts/**",
          "openspec/**",
          ".opencode/**",
          "public/fonts/**",
          ".workflow/architecture-report.json",
          ".workflow/seo-report.json",
          ".workflow/qa-report.json",
          ".workflow/cro-report.json",
          "package.json",
          "package-lock.json",
          "playwright.config.ts",
          "tsconfig.json",
          "eslint.config.mjs",
          ...GENERATED_READ_ONLY,
        ],
      },
      acceptance: [
        "Read every .workflow/*-report.json audit report copied into the worktree.",
        "Fix every confirmed finding, including copy and PageSpec findings; use prototype/copy.json and page-spec.json as the sources and run npm run content:materialize:force for generated outputs.",
        "Add or update the regression test that would have caught each fixed finding and update visual baselines only for intentional UI changes.",
        "Do not edit the audit reports, engine, workflow, scripts, package files or generated outputs directly.",
        "npm run lint, typecheck, build, test:unit, test:integration, test:e2e and check:code-quality pass.",
        "If no remediation is needed, complete without producing a pull request.",
      ],
      behaviors: [],
      skills: [
        "building-components",
        "astro-production",
        "seo-audit",
        "playwright-cli",
        "web-design-guidelines",
        "workflow-handoff",
      ],
      quality: quality(),
      dependsOn: [lastAuditId],
      allowEmpty: true,
      status: "pending",
    },
  });

  if (spec.deployment.pipeline === "github-actions") {
    const pipelineId = taskId(index, "production-pipeline");
    index += 1;
    const published = spec.integrations.sanity?.publicContent === "published";
    const hasSanity = Boolean(spec.integrations.sanity);
    const autoPublish =
      hasSanity && (spec.integrations.sanity?.publish?.mode ?? "manual") === "auto";
    entries.push({
      pageId: mainPageId,
      sectionId: "global",
      task: {
        id: pipelineId,
        title: `[${mainPageId}] Production pipeline`,
        description: `Prepare the GitHub Actions production pipeline, the deployment headers and the runtime publishing endpoints for ${spec.project.name}. The header mirror lives in scripts/deploy/vercel-headers.mjs; do not edit astro.config.mjs.`,
        agent: hasSanity ? "sanity-integrator" : "astro-builder",
        pageId: mainPageId,
        sectionId: "global",
        files: {
          owned: [
            ".github/workflows/**",
            "vercel.json",
            "src/deploy/**",
            "docs/production.md",
            "README.md",
            ...(hasSanity
              ? [
                  ...(autoPublish ? ["src/pages/api/**", "docs/publish.md"] : []),
                  "src/pages/index.astro",
                  "src/sanity/*.ts",
                  "src/sanity/preview/**",
                ]
              : []),
          ],
          readOnly: ["page-spec.json", "docs/sanity-preview.md", ...GENERATED_READ_ONLY],
        },
        acceptance: [
          "deployment.pipeline is github-actions: .github/workflows/ci.yml runs every gate only for deployment.productionBranch on push and pull request, plus workflow_dispatch; test and development branches never trigger GitHub Actions.",
          "ci.yml uploads the visual snapshots artifact so the Linux baselines can be generated and downloaded when the CI platform differs from the local Windows baseline.",
          "deploy.yml never triggers on push, including deployment.productionBranch: it runs only on workflow_dispatch and, when Sanity auto publish is enabled, on repository_dispatch (sanity-publish), with one concurrency group.",
          "The deploy job runs under the production environment with required reviewers.",
          "Concurrency queues deploy runs instead of cancelling an in-flight deploy.",
          "Failed runs upload Playwright reports and test results as artifacts.",
          "deploy.yml installs dependencies with npm ci and Playwright browsers, then runs lint, typecheck, unit, integration and behavior e2e before the build.",
          "The deploy workflow builds once with vercel build --prod and reuses .vercel/output for gates, e2e and the prebuilt deploy; it never runs a second npm run build.",
          "vercel deploy creates a preview deployment, vercel inspect --wait confirms READY, the smoke test runs against the preview URL, and vercel promote promotes only after smoke passes.",
          "The workflow never deploys directly with --prod; it promotes after the preview smoke and repeats the smoke on the production URL.",
          "After READY, a smoke request to the production URL returns 200 and a known marker or sitemap before success is reported.",
          "A publish received while DEPLOY_ENABLED is not true writes deploymentStatus disabled with the reason instead of leaving the document queued.",
          "The build mirrors public/_headers into .vercel/output/config.json and fails when required headers are missing.",
          "The workflow caches npm and sets job and build/deploy step timeouts.",
          "When Sanity is enabled, deploy.yml sets SANITY_ENV=production and mirrors public/_headers into the host config before deploying.",
          "deploy.yml gates the deploy job with the repository variable DEPLOY_ENABLED, skips the deploy cleanly when the switch is off and never fails a run for a disabled deploy.",
          "No deployment runs during implementation; the task only prepares files and configuration from the documented .env names.",
          "Development works end to end with the local .env only: Publish is the dev action that publishes the document, calls the local relay, and the runner promotes the published content and runs tests without commit or deploy.",
          "After the Sanity task merges, the engine runs npm run sanity:seed against the development dataset automatically; seed failures are reported but do not fail the task. It does not run sanity:media; media promotion is editorial.",
          "The Studio, preview and public build read the dataset from PUBLIC_SANITY_DATASET or SANITY_DATASET using the PageSpec datasets as defaults; development and production never share a dataset.",
          "When Sanity is enabled, the deploy workflow runs npm run sanity:media:check before vercel build; the check is offline, fails on stale/missing managed media and never downloads from Sanity.",
          "Source media lives in src/assets/<section> or src/assets/shared; Sanity defaults live in src/assets/sanity/defaults and overrides in src/assets/sanity/overrides; nothing is stored under public/media or public/sanity.",
          "The pipeline variant follows integrations.sanity and publish.mode: no Sanity is a simple deploy; Sanity manual deploys on manual dispatch with sanity:media:check; Sanity auto uses the relay, bot commit and deploymentStatus.",
          "The public site keeps seo.robots from the PageSpec; only /admin and /preview are always noindex.",
          "The deploy workflow mirrors public/_headers into .vercel/output/config.json with scripts/deploy/vercel-headers.mjs after vercel build; astro.config.mjs stays read-only and no Astro build hook is added.",
          "vercel.json disables automatic production deployments for deployment.productionBranch and mirrors the public headers.",
          "The production build receives security and cache headers through the host-native format; public/_headers stays the source of truth.",
          ...(hasSanity
            ? [
                ...(autoPublish
                  ? [
                      "src/pages/api/sanity/publish.ts and status.ts run on demand, require a relay secret, set no-store and never expose tokens.",
                      "The relay validates the revision, writes deploymentStatus queued with steps and dispatches repository_dispatch; the workflow checks DEPLOY_ENABLED and writes deploymentStatus disabled when the switch is off.",
                      "The workflow runs sanity:content:pull --force --strict, sanity:media:check, lint, typecheck, unit, integration, one vercel build, behavior e2e, preview deploy, smoke, bot commit and vercel promote.",
                      "The workflow updates deploymentStatus mode, step, progress and steps through content, media, build, preview, smoke, promote and production smoke; failures are visible in the colored Studio banner.",
                      "In development, the built-in publish action is replaced by a dev publish action that publishes the document and calls the local relay; the runner promotes the published content on the development dataset and runs tests without commit or deploy.",
                      "The development relay rejects a second publish with 409 while a fresh run is pending and treats a pending status older than 15 minutes as stale, so two runners never write the same files at once.",
                      "package.json exposes sanity:publish:test and sanity:deploy:status for the development runner and the deploy workflow; the pipeline consumes the CLI created by the Sanity tasks.",
                      "The runner and relay never spawn .cmd files directly: they use process.execPath with npm_execpath and only fall back to npm with shell on Windows when npm_execpath is unavailable.",
                      "The pipeline never creates or edits package.json, src/sanity/cli/** or src/images/**; if the CLI or a script is missing, it blocks with missingSpec.",
                      "sanity:publish:test runs the development promotion and tests without commit or deploy.",
                      "sanity:deploy:status writes the deploymentStatus document with status, rev, deploy URL, run URL and failure reason.",
                      "No PR is required; the bot commit uses DEPLOY_BOT_TOKEN with branch protection bypass and [skip ci].",
                    ]
                  : [
                      "Sanity manual mode: promotion and commit happen in the content PR; the deploy workflow runs on manual dispatch and runs sanity:media:check without a relay or bot.",
                    ]),
                ...(published
                  ? [
                      "Public pages read the published document through resolveSiteContent() with a static-data fallback; components never query Sanity.",
                      "The public build uses SANITY_DATASET=production and fails when the published document is missing or invalid.",
                    ]
                  : []),
              ]
            : [
                "Without Sanity, the pipeline is a simple build + preview + smoke + promote; it has no sanity:* command, relay, bot, deploymentStatus or src/assets/sanity.",
              ]),
          "No secret is committed; secrets are documented by name only.",
          "All repository artifacts are in English: folders, files, docs, workflows, jobs, schemas, fields, envs, commits, tests and logs.",
          "docs/production.md and docs/publish.md document the production and publish variants, the environment matrix, webhook setup, rollback and troubleshooting.",
          "README maps every production secret and environment variable one-to-one with .env.example without values, for projects with and without Sanity.",
          "README stays minimal and uses these sections in order: Manual setup, Environment variables, Start from zero, Commands, Production, Media, Docs; one line per command and no engine internals.",
          "README documents the source and managed media folders, the promotion commands, the offline media check and the manual orphan commands, and links docs/sanity-media.md.",
          "docs/production.md documents the committed media check before the build, the code-asset fallback and the maintenance commands for projects with Sanity.",
          ".env.example keeps development variables active and deploy variables commented/empty for after finalization; the workflow never reads .env.",
          "npm run check:environment and npm run check:pipeline pass for the selected variant.",
        ],
        behaviors: [],
        skills: ["astro-production", "frontend-design"],
        quality: quality(),
        dependsOn: [
          foundationId,
          ...(sanityPreviewId ? [sanityPreviewId] : []),
          ...(sanityOverridesId ? [sanityOverridesId] : []),
          ...(sanityCopyPromotionId ? [sanityCopyPromotionId] : []),
        ],
        status: "pending",
      },
    });

    if (autoPublish) {
      const statusId = taskId(index, "editorial-status");
      entries.push({
        pageId: mainPageId,
        sectionId: "global",
        task: {
          id: statusId,
          title: `[${mainPageId}] Editorial deploy status`,
          description: `Add the deployment status document, the Studio banner and the preview-and-publish action for ${spec.project.name}.`,
          agent: "sanity-integrator",
          pageId: mainPageId,
          sectionId: "global",
          files: {
            owned: [
              "src/sanity/studio/**",
              "sanity.config.ts",
              "package.json",
              "tests/project/e2e/admin.spec.ts",
            ],
            readOnly: [
              "page-spec.json",
              "docs/sanity-preview.md",
              "docs/production.md",
              ...GENERATED_READ_ONLY,
            ],
          },
          acceptance: [
            "deploymentStatus is a document with environment, status, documentRev, requestedRev, deployedRev, deploymentId, readyState, requestedAt, finishedAt, deployUrl, runUrl and failureReason.",
            "The Deploy status document shows a status banner with the current state and the last run.",
            "The Studio menu shows a 'Deploy status' item with the latest runs.",
            ...(published
              ? [
                  "A 'Preview and publish' action opens the preview, asks for confirmation and publishes the document.",
                  "After publishing, the action polls the status document and reports progress, success or failure.",
                  "In development, publishing reports a local status without a pipeline; production builds disable that path.",
                ]
              : [
                  "The Studio shows publish-and-deploy status; the Sanity webhook/relay dispatches the automated pipeline and no PR is required.",
                  "In development, the built-in publish action is replaced by a dev publish action that publishes the document, calls the local relay and shows live deployment steps without commit or deploy.",
                  "The status banner and Deploy status item read deploymentStatus written by the relay and deploy workflow.",
                ]),
            "Polling stops after a timeout and points to the run instead of waiting forever.",
            "A manual sanity:baseline:check script compares the published document with src/static-data and reports drift without failing the build.",
            "Document actions use the current Sanity API and avoid deprecated callbacks such as onComplete.",
            "npm run typecheck and tests/project/e2e/admin.spec.ts pass.",
          ],
          behaviors: [],
          skills: ["astro-production", "building-components"],
          quality: quality(),
          dependsOn: [pipelineId],
          status: "pending",
        },
      });
    }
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

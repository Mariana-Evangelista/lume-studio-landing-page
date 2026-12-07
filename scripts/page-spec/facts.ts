import type { Behavior, PageSpecV2, SanityIntegration } from "../../src/engine/schemas";
import { parseRulesList } from "./rules";

export type ProjectFacts = {
  id?: string;
  name?: string;
  siteType?: "landing" | "institutional";
  baseUrl?: string;
  defaultLocale?: string;
  locales?: string[];
};

export type SeoFacts = {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: string;
};

export type PageFacts = {
  id: string;
  path: string;
  name: string;
  type?: "landing" | "institutional" | "content";
  source?: string;
  seo?: SeoFacts;
};

export type SanityFacts = {
  projectId?: string;
  dataset?: string;
  studioUrl?: string;
};

export type IntegrationFacts = {
  sanity?: SanityFacts;
};

export type RulesEnv = Readonly<Record<string, string | undefined>>;

export type RulesFacts = {
  project?: ProjectFacts;
  routes?: string[];
  pages?: PageFacts[];
  rules?: string[];
  seo?: SeoFacts;
  integrations?: IntegrationFacts;
  behaviors?: Behavior[];
  libraries?: {
    allowed?: string[];
    forbidden?: string[];
  };
  deployment?: {
    mode?: "static" | "server";
    adapter?: "node" | "vercel" | "netlify" | "cloudflare";
    sanityIntegration?: boolean;
  };
  acceptance?: {
    routes?: string[];
    requiredSelectors?: string[];
    visualTolerance?: number;
    maxRepairAttempts?: number;
  };
};

const HEADING_PATTERN = /^##\s+(.+?)\s*$/;

function sectionText(rules: string, heading: string): string | undefined {
  const lines = rules.split(/\r?\n/);
  const start = lines.findIndex(
    (line) => HEADING_PATTERN.exec(line)?.[1]?.toLowerCase() === heading.toLowerCase(),
  );
  if (start === -1) return undefined;

  const end = lines.findIndex((line, index) => index > start && HEADING_PATTERN.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}

function fields(block: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!block) return result;

  for (const line of block.split(/\r?\n/)) {
    const match = /^-\s*([^:]+):\s*(.+)$/.exec(line.trim());
    if (!match) continue;
    result[match[1]!.trim().toLowerCase()] = match[2]!.trim();
  }

  return result;
}

function tableCells(line: string): string[] | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) return undefined;
  return trimmed
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

function isSeparator(cells: readonly string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function tableRows(block: string | undefined): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  let header: string[] | undefined;

  for (const line of (block ?? "").split(/\r?\n/)) {
    const cells = tableCells(line);
    if (!cells) continue;
    if (!header) {
      header = cells.map((cell) => cell.toLowerCase());
      continue;
    }
    if (isSeparator(cells)) continue;

    const row: Record<string, string> = {};
    header.forEach((key, index) => {
      row[key] = cells[index] ?? "";
    });
    rows.push(row);
  }

  return rows;
}

function routes(block: string | undefined): string[] {
  if (!block) return [];
  return block
    .split(/\r?\n/)
    .map((line) => /^-\s*(\/\S*)\s*$/.exec(line.trim())?.[1])
    .filter((route): route is string => Boolean(route));
}

function list(value: string | undefined): string[] | undefined {
  if (!value) return undefined;
  const entries = value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return entries.length > 0 ? entries : undefined;
}

function selectors(value: string | undefined): string[] | undefined {
  if (!value) return undefined;

  const entries: string[] = [];
  let current = "";
  let depth = 0;
  let quote: string | undefined;

  for (const character of value) {
    if (quote) {
      current += character;
      if (character === quote) quote = undefined;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      current += character;
      continue;
    }
    if (character === "[" || character === "(") depth += 1;
    if (character === "]" || character === ")") depth = Math.max(0, depth - 1);
    if (character === "," && depth === 0) {
      entries.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  entries.push(current);

  const parsed = entries.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
  return parsed.length > 0 ? parsed : undefined;
}

function boolean(value: string | undefined): boolean | undefined {
  if (!value) return undefined;
  if (/^(true|yes|on)$/i.test(value)) return true;
  if (/^(false|no|off)$/i.test(value)) return false;
  return undefined;
}

function adapter(value: string | undefined): NonNullable<RulesFacts["deployment"]>["adapter"] {
  if (!value) return undefined;
  const normalized = value.toLowerCase();
  if (normalized.includes("vercel")) return "vercel";
  if (normalized.includes("netlify")) return "netlify";
  if (normalized.includes("cloudflare")) return "cloudflare";
  if (normalized.includes("node")) return "node";
  return undefined;
}

function projectFacts(block: string | undefined): ProjectFacts | undefined {
  const values = fields(block);
  const project: ProjectFacts = {};

  if (values.id) project.id = values.id;
  if (values.name) project.name = values.name;
  if (values.baseurl) project.baseUrl = values.baseurl;
  if (values.sitetype === "landing" || values.sitetype === "institutional") {
    project.siteType = values.sitetype;
  }
  if (values.defaultlocale) project.defaultLocale = values.defaultlocale;
  if (values.locales) project.locales = list(values.locales);

  return Object.keys(project).length > 0 ? project : undefined;
}

function pageFacts(block: string | undefined): PageFacts[] | undefined {
  const pages: PageFacts[] = [];

  for (const row of tableRows(block)) {
    const id = row.id?.trim();
    const path = row.path?.trim();
    const name = row.name?.trim();
    if (!id || !path || !name) continue;

    const type =
      row.type === "landing" || row.type === "institutional" || row.type === "content"
        ? row.type
        : undefined;

    pages.push({
      id,
      path,
      name,
      ...(type ? { type } : {}),
      ...(row.source?.trim() ? { source: row.source.trim() } : {}),
    });
  }

  return pages.length > 0 ? pages : undefined;
}

function integrationsFacts(
  block: string | undefined,
  env: RulesEnv = {},
): IntegrationFacts | undefined {
  const values = fields(block);
  const projectId = values["sanity projectid"] ?? env.SANITY_PROJECT_ID;
  const dataset = values["sanity dataset"] ?? env.SANITY_DATASET;
  const studioUrl = values["sanity studiourl"] ?? env.SANITY_STUDIO_URL;
  const sanity: SanityFacts = {};

  if (projectId) sanity.projectId = projectId;
  if (dataset) sanity.dataset = dataset;
  if (studioUrl) sanity.studioUrl = studioUrl;

  return Object.keys(sanity).length > 0 ? { sanity } : undefined;
}

const BEHAVIOR_TRIGGERS = new Set<Behavior["trigger"]>([
  "click",
  "submit",
  "scroll",
  "hover",
  "load",
  "timer",
  "visible",
]);

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith("'") && trimmed.endsWith("'")) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"')))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function behaviorFacts(block: string | undefined): Behavior[] | undefined {
  const behaviors: Behavior[] = [];
  let current: Record<string, string> | undefined;

  const flush = (): void => {
    if (!current) return;
    const trigger = current.trigger?.toLowerCase();
    const behavior: Behavior = {
      id: unquote(current.id ?? ""),
      trigger: BEHAVIOR_TRIGGERS.has(trigger as Behavior["trigger"])
        ? (trigger as Behavior["trigger"])
        : "click",
      target: unquote(current.target ?? ""),
      action: unquote(current.action ?? ""),
      expectedResult: unquote(current.expectedresult ?? ""),
    };

    if (current.precondition?.trim()) behavior.precondition = current.precondition.trim();
    if (current.accessibilityassertion?.trim()) {
      behavior.accessibilityAssertion = current.accessibilityassertion.trim();
    }
    if (current.analyticsevent?.trim()) behavior.analyticsEvent = current.analyticsevent.trim();

    if (behavior.id && behavior.target && behavior.action && behavior.expectedResult) {
      behaviors.push(behavior);
    }
    current = undefined;
  };

  for (const line of (block ?? "").split(/\r?\n/)) {
    const match = /^-\s*([^:]+):\s*(.+)$/.exec(line.trim());
    if (!match) continue;

    const key = match[1]!.trim().toLowerCase();
    const value = match[2]!.trim();
    if (key === "id") {
      flush();
      current = { id: value };
      continue;
    }
    if (!current) continue;
    current[key] = value;
  }

  flush();
  return behaviors.length > 0 ? behaviors : undefined;
}

function seoFacts(block: string | undefined): SeoFacts | undefined {
  const values = fields(block);
  const seo: SeoFacts = {};

  if (values.title) seo.title = values.title;
  if (values.description) seo.description = values.description;
  if (values.canonical) seo.canonical = values.canonical;
  if (values.robots) seo.robots = values.robots;

  return Object.keys(seo).length > 0 ? seo : undefined;
}

function librariesFacts(block: string | undefined): RulesFacts["libraries"] | undefined {
  const values = fields(block);
  const libraries: NonNullable<RulesFacts["libraries"]> = {};

  if (values.allowed) libraries.allowed = list(values.allowed);
  if (values.forbidden) libraries.forbidden = list(values.forbidden);

  return Object.keys(libraries).length > 0 ? libraries : undefined;
}

function deploymentFacts(block: string | undefined): RulesFacts["deployment"] | undefined {
  const values = fields(block);
  const deployment: NonNullable<RulesFacts["deployment"]> = {};
  const deployText = block?.match(/deploy\s+in\s+([^\n]+)/i)?.[1];

  if (values.mode === "static" || values.mode === "server") deployment.mode = values.mode;
  deployment.adapter = adapter(values.adapter ?? deployText);
  deployment.sanityIntegration = boolean(values["sanity integration"]);

  return Object.values(deployment).some((value) => value !== undefined) ? deployment : undefined;
}

function acceptanceFacts(block: string | undefined): RulesFacts["acceptance"] | undefined {
  const values = fields(block);
  const acceptance: NonNullable<RulesFacts["acceptance"]> = {};

  if (values.routes) acceptance.routes = list(values.routes);
  if (values.requiredselectors) {
    const parsed = selectors(values.requiredselectors);
    if (parsed) acceptance.requiredSelectors = parsed;
  }
  if (values.visualtolerance) {
    const tolerance = Number(values.visualtolerance);
    if (Number.isFinite(tolerance)) acceptance.visualTolerance = tolerance;
  }
  if (values.maxrepairattempts) {
    const attempts = Number(values.maxrepairattempts);
    if (Number.isInteger(attempts)) acceptance.maxRepairAttempts = attempts;
  }

  return Object.keys(acceptance).length > 0 ? acceptance : undefined;
}

function withLocaleFacts(
  project: ProjectFacts | undefined,
  block: string | undefined,
): ProjectFacts | undefined {
  const values = fields(block);
  if (!values.defaultlocale && !values.locales) return project;

  const merged: ProjectFacts = { ...project };
  if (values.defaultlocale) merged.defaultLocale = values.defaultlocale;
  if (values.locales) merged.locales = list(values.locales);
  return merged;
}

export function parseRulesFacts(rules: string, env: RulesEnv = {}): RulesFacts {
  const sectionRoutes = routes(sectionText(rules, "Routes"));
  const acceptance = acceptanceFacts(sectionText(rules, "Acceptance"));
  const project = withLocaleFacts(
    projectFacts(sectionText(rules, "Project")),
    sectionText(rules, "Locales"),
  );
  const rulesList = parseRulesList(rules);
  const deployment = deploymentFacts(sectionText(rules, "Deployment"));
  const integrationBlock = sectionText(rules, "Integrations");
  const useEnv = deployment?.sanityIntegration === true || Boolean(integrationBlock?.trim());
  const facts: RulesFacts = {
    project,
    routes: sectionRoutes.length > 0 ? sectionRoutes : acceptance?.routes,
    pages: pageFacts(sectionText(rules, "Pages")),
    rules: rulesList.present ? rulesList.rules : undefined,
    seo: seoFacts(sectionText(rules, "SEO")),
    integrations: integrationsFacts(integrationBlock, useEnv ? env : {}),
    behaviors: behaviorFacts(sectionText(rules, "Behaviors")),
    libraries: librariesFacts(sectionText(rules, "Libraries")),
    deployment,
    acceptance,
  };

  for (const key of Object.keys(facts) as Array<keyof RulesFacts>) {
    if (facts[key] === undefined) delete facts[key];
  }

  return facts;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function applyProject(spec: PageSpecV2, project: ProjectFacts | undefined): void {
  if (!project) return;

  if (project.id) spec.project.id = project.id;
  if (project.name) spec.project.name = project.name;
  if (project.siteType) spec.project.siteType = project.siteType;
  if (project.baseUrl) spec.project.baseUrl = project.baseUrl;
  if (project.defaultLocale) spec.project.defaultLocale = project.defaultLocale;
  if (project.locales) spec.project.locales = unique(project.locales);

  if (!spec.project.locales.includes(spec.project.defaultLocale)) {
    spec.project.locales = unique([...spec.project.locales, spec.project.defaultLocale]);
  }
}

function adapterPackages(adapter: string | undefined): string[] {
  switch (adapter) {
    case "vercel":
      return ["@astrojs/vercel"];
    case "netlify":
      return ["@astrojs/netlify"];
    case "cloudflare":
      return ["@astrojs/cloudflare"];
    case "node":
      return ["@astrojs/node"];
    default:
      return [];
  }
}

function applySanity(spec: PageSpecV2, enabled: boolean | undefined): void {
  if (enabled === undefined) return;

  if (!enabled) {
    if (spec.integrations) delete spec.integrations.sanity;
    spec.libraries.allowed = spec.libraries.allowed.filter(
      (library) => library !== "@sanity/client" && library !== "@sanity/astro",
    );
    return;
  }

  const existing = spec.integrations?.sanity;
  const defaults: SanityIntegration = {
    apiVersion: "2026-01-01",
    readTokenEnv: "SANITY_READ_TOKEN",
    writeTokenEnv: "SANITY_WRITE_TOKEN",
    previewSecretEnv: "SANITY_PREVIEW_SECRET",
    publicContent: "code",
    releases: false,
    publish: {
      mode: "manual",
      relayRoute: "/api/sanity/publish",
      statusDocument: "deploymentStatus",
      dev: { mode: "test", runner: "local" },
    },
    media: { video: false },
    preview: { mode: "on-demand", route: "/preview" },
  };
  const previewMode =
    existing?.preview?.mode === "off"
      ? "on-demand"
      : (existing?.preview?.mode ?? defaults.preview.mode);

  spec.integrations = {
    ...spec.integrations,
    sanity: {
      ...defaults,
      ...existing,
      publish: {
        ...defaults.publish,
        ...existing?.publish,
        dev: { ...defaults.publish.dev, ...existing?.publish?.dev },
      },
      preview: { ...defaults.preview, ...existing?.preview, mode: previewMode },
    },
  };

  const required = ["@sanity/client", "@sanity/astro"];
  if (previewMode === "on-demand") required.push(...adapterPackages(spec.deployment.adapter));

  spec.libraries.allowed = unique([...spec.libraries.allowed, ...required]);
}

type SpecPage = PageSpecV2["content"]["pages"][number];

function applyPages(spec: PageSpecV2, pages: PageFacts[]): void {
  spec.project.siteType = "institutional";
  const existingPages = spec.content.pages ?? [];
  spec.content.pages = pages.map((factsPage) => {
    const existing =
      existingPages.find((page) => page.id === factsPage.id) ??
      existingPages.find((page) => page.path === factsPage.path);
    const source = factsPage.source ?? existing?.source;
    const seo = factsPage.seo || existing?.seo ? { ...existing?.seo, ...factsPage.seo } : undefined;

    const page: SpecPage = {
      id: factsPage.id,
      path: factsPage.path,
      name: factsPage.name,
      type: factsPage.type ?? existing?.type ?? "institutional",
      sections: existing?.sections ?? [],
      ...(source ? { source } : {}),
      ...(seo ? { seo } : {}),
    };
    return page;
  });
}

function mergeBehaviors(existing: Behavior[], facts: Behavior[]): Behavior[] {
  const byId = new Map(existing.map((behavior) => [behavior.id, behavior]));
  for (const behavior of facts) {
    byId.set(behavior.id, behavior);
  }
  return [...byId.values()];
}

function applyIntegrationFacts(spec: PageSpecV2, facts: IntegrationFacts): void {
  const sanity = facts.sanity;
  if (!sanity) return;

  applySanity(spec, true);
  const current = spec.integrations?.sanity;
  if (!current) return;

  spec.integrations = {
    ...spec.integrations,
    sanity: {
      ...current,
      ...(sanity.projectId ? { projectId: sanity.projectId } : {}),
      ...(sanity.dataset ? { dataset: sanity.dataset } : {}),
      ...(sanity.studioUrl ? { studioUrl: sanity.studioUrl } : {}),
    },
  };
}

export function applyRulesFacts(spec: PageSpecV2, facts: RulesFacts): PageSpecV2 {
  const next = structuredClone(spec);

  applyProject(next, facts.project);

  if (facts.pages) applyPages(next, facts.pages);
  if (facts.rules !== undefined) next.rules = unique(facts.rules);
  if (facts.behaviors) next.behaviors = mergeBehaviors(next.behaviors ?? [], facts.behaviors);

  if (facts.seo) next.seo = { ...next.seo, ...facts.seo };

  if (facts.libraries?.allowed) {
    next.libraries.allowed = unique(facts.libraries.allowed);
  }
  if (facts.libraries?.forbidden) {
    next.libraries.forbidden = unique(facts.libraries.forbidden);
  }

  if (facts.deployment?.mode) next.deployment.mode = facts.deployment.mode;
  if (facts.deployment?.adapter) next.deployment.adapter = facts.deployment.adapter;

  applySanity(next, facts.deployment?.sanityIntegration);
  if (facts.integrations?.sanity && facts.deployment?.sanityIntegration !== false) {
    applyIntegrationFacts(next, facts.integrations);
  }

  const routeFacts = facts.acceptance?.routes ?? facts.routes;
  if (routeFacts && routeFacts.length > 0) {
    next.acceptance = { ...next.acceptance, routes: unique(routeFacts) };
  }
  if (facts.acceptance?.requiredSelectors) {
    next.acceptance.requiredSelectors = unique(facts.acceptance.requiredSelectors);
  }
  if (facts.acceptance?.visualTolerance !== undefined) {
    next.acceptance.visualTolerance = facts.acceptance.visualTolerance;
  }
  if (facts.acceptance?.maxRepairAttempts !== undefined) {
    next.acceptance.maxRepairAttempts = facts.acceptance.maxRepairAttempts;
  }

  return next;
}

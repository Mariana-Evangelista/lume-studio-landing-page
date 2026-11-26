import type { PageSpecV2, SanityIntegration } from "../../src/engine/schemas";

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

export type RulesFacts = {
  project?: ProjectFacts;
  routes?: string[];
  seo?: SeoFacts;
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

export function parseRulesFacts(rules: string): RulesFacts {
  const sectionRoutes = routes(sectionText(rules, "Routes"));
  const acceptance = acceptanceFacts(sectionText(rules, "Acceptance"));
  const project = withLocaleFacts(
    projectFacts(sectionText(rules, "Project")),
    sectionText(rules, "Locales"),
  );
  const facts: RulesFacts = {
    project,
    routes: sectionRoutes.length > 0 ? sectionRoutes : acceptance?.routes,
    seo: seoFacts(sectionText(rules, "SEO")),
    libraries: librariesFacts(sectionText(rules, "Libraries")),
    deployment: deploymentFacts(sectionText(rules, "Deployment")),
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

function applySanity(spec: PageSpecV2, enabled: boolean | undefined): void {
  if (enabled === undefined) return;

  if (!enabled) {
    if (spec.integrations) delete spec.integrations.sanity;
    spec.libraries.allowed = spec.libraries.allowed.filter(
      (library) => library !== "@sanity/client",
    );
    return;
  }

  const existing = spec.integrations?.sanity;
  const defaults: SanityIntegration = {
    apiVersion: "2026-01-01",
    readTokenEnv: "SANITY_READ_TOKEN",
    writeTokenEnv: "SANITY_WRITE_TOKEN",
    previewSecretEnv: "SANITY_PREVIEW_SECRET",
    preview: { mode: "off", route: "/preview" },
  };

  spec.integrations = {
    ...spec.integrations,
    sanity: {
      ...defaults,
      ...existing,
      preview: { ...defaults.preview, ...existing?.preview },
    },
  };

  if (!spec.libraries.allowed.includes("@sanity/client")) {
    spec.libraries.allowed = [...spec.libraries.allowed, "@sanity/client"];
  }
}

export function applyRulesFacts(spec: PageSpecV2, facts: RulesFacts): PageSpecV2 {
  const next = structuredClone(spec);

  applyProject(next, facts.project);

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

  const routeFacts = facts.acceptance?.routes ?? facts.routes;
  if (routeFacts && routeFacts.length > 0) {
    next.acceptance = { ...next.acceptance, routes: unique(routeFacts) };
  }
  if (facts.acceptance?.visualTolerance !== undefined) {
    next.acceptance.visualTolerance = facts.acceptance.visualTolerance;
  }
  if (facts.acceptance?.maxRepairAttempts !== undefined) {
    next.acceptance.maxRepairAttempts = facts.acceptance.maxRepairAttempts;
  }

  return next;
}

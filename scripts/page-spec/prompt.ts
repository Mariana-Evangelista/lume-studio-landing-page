import { z } from "zod";
import { PageSpecV2Schema } from "../../src/engine/schemas/page-spec-v2";
import {
  collectGuidanceCopyKeys,
  collectVisibleCopyKeys,
  type PrototypePackageInput,
} from "./inputs";

export type PageSpecPromptInput = {
  rules: string;
  prototype: PrototypePackageInput;
  resolvedIntegrations?: {
    sanity?: {
      projectId?: string;
      dataset?: string;
      studioUrl?: string;
    };
  };
};

const REPORT_SUMMARY_KEYS = [
  "chosenDirection",
  "humanDirectionNote",
  "qualityGateResult",
  "effectiveTokens",
  "structure",
  "copySummary",
  "visualBriefDigest",
  "referenceBoard",
] as const;

export const PAGE_SPEC_PROMPT_SCHEMA = JSON.stringify(
  z.toJSONSchema(PageSpecV2Schema, { target: "draft-2020-12", io: "input" }),
  null,
  2,
);

export function summarizeDesignReport(
  report: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!report) {
    return undefined;
  }

  const summary: Record<string, unknown> = {};
  for (const key of REPORT_SUMMARY_KEYS) {
    if (report[key] !== undefined) {
      summary[key] = report[key];
    }
  }

  return summary;
}

function renderPageSources(pages: PrototypePackageInput["pages"]): string[] {
  const lines: string[] = [];

  for (const page of pages) {
    lines.push(`### page source: ${page.path}`);
    lines.push("");
    lines.push("```html");
    lines.push(page.html);
    lines.push("```");
    lines.push("");
  }

  return lines;
}

export function buildPageSpecPrompt(input: PageSpecPromptInput): string {
  const { rules, prototype } = input;
  const visibleCopyKeys = collectVisibleCopyKeys(prototype.copy);
  const guidanceCopyKeys = collectGuidanceCopyKeys(prototype.copy);
  const report = summarizeDesignReport(prototype.report);

  const lines: string[] = [
    "You are page-spec-generator, the PageSpec v2 author for this repository.",
    "Return exactly one JSON document and nothing else: no prose, no markdown fences, no trailing text.",
    "",
    "## Output contract",
    "",
    "- Return a PageSpec v2 document only when rules.md and the resolved integration facts below state every required fact.",
    '- If any required fact is absent from those sources, return {"missing": ["<fact> is required in rules.md under <section>", ...]} instead of a PageSpec. Never guess.',
    "- Required facts: project id, name, siteType, baseUrl, default locale and locales; every route; every page id, path, name and source for institutional sites; every section id, type, order and copy key; SEO title, description and canonical; libraries.allowed; deployment mode; acceptance routes.",
    "- When rules.md contains ## Rules, return every rule as a string in the top-level rules array. Omit rules when the section is absent.",
    "- Never invent copy, copy keys, routes, SEO text, locales, integrations, behaviors, analytics events or viewport sizes. Only use facts stated in rules.md or evidenced by the prototype structure.",
    "- The command applies project, locale, route, page, rule, SEO, integration, behavior, library, deployment and acceptance facts from rules.md after generation. Return those facts, but do not infer alternatives.",
    "- The command also takes section type, order and source from rules.md and the prototype, adds standard behaviors for known data attributes, every external http(s) link, reveal and drift motion, and supplies notFound when needed. Those values are replaced.",
    "- Copy values live only in copy.json. Reference a key with copyKey and never include copy values or the legacy section copy field.",
    "- Fonts are collected from the prototype by the command and written to designReference.fonts. Do not invent font families or font files.",
    "- Page sources are relative to the prototype root: use the page source paths exactly as listed below. Never prefix them with the root directory.",
    "- Use only fields from the schema below. Set schemaVersion to 2.",
    "- Do not write files. The command owns page-spec.json and writes it after validation.",
    "",
    "## PageSpec v2 JSON Schema",
    "",
    PAGE_SPEC_PROMPT_SCHEMA,
    "",
    "## rules.md",
    "",
    "```markdown",
    rules,
    "```",
    "",
    ...(input.resolvedIntegrations?.sanity
      ? [
          "## Resolved integration facts",
          "",
          "These resolved values are authoritative for integrations.sanity:",
          "",
          ...(input.resolvedIntegrations.sanity.projectId
            ? [`- sanity projectId: ${input.resolvedIntegrations.sanity.projectId}`]
            : []),
          ...(input.resolvedIntegrations.sanity.dataset
            ? [`- sanity dataset: ${input.resolvedIntegrations.sanity.dataset}`]
            : []),
          ...(input.resolvedIntegrations.sanity.studioUrl
            ? [`- sanity studioUrl: ${input.resolvedIntegrations.sanity.studioUrl}`]
            : []),
          "",
        ]
      : []),
    "## Prototype package",
    "",
    "The prototype is evidence for structure only. Do not copy markup into the PageSpec.",
    "The command reconciles every prototype section and every rules.md section with a visible copy key after generation. Omit a section only when it has no visible copy.",
    "",
    `Entry: ${prototype.entry}`,
    `Pages (source relative to the prototype root, in deterministic order): ${prototype.pages
      .map((page) => page.path)
      .join(", ")}`,
    `Screenshots: ${prototype.screenshots.length > 0 ? prototype.screenshots.join(", ") : "(none)"}`,
    "",
    ...renderPageSources(prototype.pages),
    "## copy.json visible keys",
    "",
    "Copy values are intentionally omitted. A section copyKey must be one of these visible keys.",
    "",
    ...(visibleCopyKeys.length > 0 ? visibleCopyKeys.map((key) => `- ${key}`) : ["(none)"]),
    "",
    "## copy.json guidance-only keys",
    "",
    "These entries contain guidance, not rendered copy. Never use them as a section copyKey.",
    "",
    ...(guidanceCopyKeys.length > 0 ? guidanceCopyKeys.map((key) => `- ${key}`) : ["(none)"]),
    "",
    "## design-report.json summary",
    "",
    report
      ? "```json\n" + JSON.stringify(report, null, 2) + "\n```"
      : "(not provided; rely on rules.md and the prototype structure)",
    "",
    "## Before returning",
    "",
    "- Every content.pages entry needs a source from the page list above.",
    "- Every content section needs a copyKey that exists in the copy key list above.",
    "- acceptance.routes must contain every page path exactly once, start with a slash, and leave the default locale unprefixed.",
    "- Include notFound copy when rules.md localizes the 404 page. Otherwise omit it; the command supplies the template default when src/pages/404.astro exists.",
    "- Include integrations.sanity only when rules.md or the resolved integration facts declare Sanity; then libraries.allowed must contain @sanity/client and @sanity/astro.",
    "- The prototype is evidence for motion: every data-reveal, data-drift, keyframe animation and reduced-motion rule must be preserved, never invented.",
    "- Every external http(s) URL must open in a new tab with rel=noopener noreferrer and an accessible hint.",
    "- Copy every ## Rules entry into the top-level rules array and never invent a rule.",
    "- Omit libraries.forbidden unless rules.md names forbidden libraries.",
    "- Return bare PageSpec JSON, or the missing-facts JSON envelope. Nothing else.",
    "",
  ];

  return lines.join("\n");
}

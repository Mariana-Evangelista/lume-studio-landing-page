import type { PrototypePackageInput } from "./inputs";
import { parseRulesFacts, type RulesEnv } from "./facts";
import { parseRulesList } from "./rules";

function hasSection(rules: string, heading: string): boolean {
  return new RegExp(`^##\\s+${heading}\\s*$`, "im").test(rules);
}

function prototypeSectionIds(prototype: PrototypePackageInput): number {
  const ids = new Set<string>();

  for (const page of prototype.pages) {
    for (const match of page.html.matchAll(/data-section=["']([^"']+)["']/g)) {
      const id = match[1]?.trim();
      if (id) ids.add(id);
    }
  }

  return ids.size;
}

function prototypePaths(prototype: PrototypePackageInput): Set<string> {
  return new Set(prototype.pages.map((page) => page.path.replaceAll("\\", "/")));
}

export function missingRequiredFacts(
  rules: string,
  prototype: PrototypePackageInput,
  env: RulesEnv = {},
): string[] {
  const facts = parseRulesFacts(rules, env);
  const rulesList = parseRulesList(rules);
  const missing = new Set<string>();
  const add = (field: string, section: string): void => {
    missing.add(`${field} — missing from ${section}`);
  };

  if (!facts.project?.id) add("project.id", "## Project");
  if (!facts.project?.name) add("project.name", "## Project");
  if (!facts.project?.baseUrl) add("project.baseUrl", "## Project");
  if (!facts.project?.defaultLocale) add("project.defaultLocale", "## Locales");

  const pages = facts.pages ?? [];
  const institutional = facts.project?.siteType === "institutional" || pages.length > 0;

  if (institutional) {
    if (pages.length === 0) {
      add("content.pages", "## Pages");
    } else {
      const sources = prototypePaths(prototype);
      for (const page of pages) {
        if (!page.source) {
          missing.add(`pages.${page.id}.source — missing from ## Pages`);
        } else if (!sources.has(page.source.replaceAll("\\", "/"))) {
          missing.add(
            `pages.${page.id}.source — ${page.source} is not a prototype page listed in the prototype root`,
          );
        }
      }
    }
  } else {
    if (!facts.routes?.length) add("routes", "## Routes");
    if (prototypeSectionIds(prototype) === 0 && !hasSection(rules, "Sections")) {
      add("content.sections", "## Sections");
    }
  }

  if (hasSection(rules, "Pages") && pages.length === 0) {
    add("content.pages", "## Pages (the table has no valid rows)");
  }

  if (!facts.seo?.title) add("seo.title", "## SEO");
  if (!facts.seo?.description) add("seo.description", "## SEO");
  if (!facts.seo?.canonical) add("seo.canonical", "## SEO");
  if (!facts.libraries?.allowed?.length) add("libraries.allowed", "## Libraries");

  if (rulesList.present && rulesList.rules.length === 0) {
    missing.add("rules — ## Rules exists but contains no valid rule");
  }

  if (facts.deployment?.sanityIntegration !== false && facts.integrations?.sanity) {
    if (!facts.integrations.sanity.projectId) {
      add("integrations.sanity.projectId", "## Integrations");
    }
    if (!facts.integrations.sanity.dataset) {
      add("integrations.sanity.dataset", "## Integrations");
    }
  }

  if (facts.deployment?.sanityIntegration && !facts.integrations?.sanity) {
    add("integrations.sanity.projectId", "## Integrations");
    add("integrations.sanity.dataset", "## Integrations");
  }

  return [...missing];
}

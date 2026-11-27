import type { ContentSectionV2, PageSpecV2, PageV2 } from "../../src/engine/schemas";
import {
  findVisibleCopyKey,
  hasDirectVisibleText,
  isRecord,
} from "../../src/engine/validators/copy-content";
import { DEFAULT_NOT_FOUND_COPY } from "../../src/engine/validators/not-found-content";
import type { PrototypePackageInput } from "./inputs";
import type { RulesNotFound, RulesSection, RulesSections } from "./rules";

export type ReconcileResult = {
  spec: PageSpecV2;
  warnings: string[];
  errors: string[];
};

type PrototypePageInfo = {
  slug: string;
  file: string;
  sections: string[];
};

type PageTarget = {
  key: string;
  label: string;
  sections: ContentSectionV2[];
  page?: PageV2;
  prototype?: PrototypePageInfo;
  rules: RulesSection[];
};

function cloneSpec(spec: PageSpecV2): PageSpecV2 {
  return {
    ...spec,
    content: {
      sections: (spec.content.sections ?? []).map((section) => ({ ...section })),
      pages: (spec.content.pages ?? []).map((page) => ({
        ...page,
        sections: (page.sections ?? []).map((section) => ({ ...section })),
      })),
    },
  };
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))];
}

function structurePages(report: Record<string, unknown> | undefined): Record<string, unknown>[] {
  if (!report) return [];
  const structure = report.structure;

  if (isRecord(structure) && Array.isArray(structure.pages)) {
    return structure.pages.filter(isRecord);
  }

  return [];
}

function sectionIdsFrom(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => (typeof entry === "string" ? entry : isRecord(entry) ? entry.id : undefined))
    .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
}

function sectionIdsFromHtml(html: string): string[] {
  const ids: string[] = [];
  for (const match of html.matchAll(/data-section=["']([^"']+)["']/g)) {
    const id = match[1]?.trim();
    if (id) ids.push(id);
  }
  return ids;
}

function pageSlug(file: string): string {
  return file.replace(/\.html?$/i, "").replaceAll("\\", "/");
}

function prototypePages(prototype: PrototypePackageInput): PrototypePageInfo[] {
  const structured = structurePages(prototype.report);

  return prototype.pages.map((page) => {
    const file = page.path.replaceAll("\\", "/");
    const match = structured.find((entry) => {
      const entryFile = typeof entry.file === "string" ? entry.file.replaceAll("\\", "/") : "";
      const entrySlug = typeof entry.slug === "string" ? entry.slug : "";
      return entryFile === file || (entrySlug.length > 0 && entrySlug === pageSlug(file));
    });

    const fromStructure = sectionIdsFrom(match?.sections);
    const sections = fromStructure.length > 0 ? fromStructure : sectionIdsFromHtml(page.html);
    const slug = (typeof match?.slug === "string" && match.slug) || pageSlug(file) || "index";

    return { slug, file, sections };
  });
}

function findPrototypePage(
  pages: readonly PrototypePageInfo[],
  specPage: PageV2 | undefined,
  entry: string,
): PrototypePageInfo | undefined {
  if (!specPage) {
    return (
      pages.find((page) => page.file === entry) ??
      pages.find((page) => page.slug === "index") ??
      pages[0]
    );
  }

  const source = specPage.source?.replaceAll("\\", "/");
  if (source) {
    const bySource = pages.find((page) => page.file === source);
    if (bySource) return bySource;
  }

  return (
    pages.find((page) => page.slug === specPage.id) ??
    pages.find((page) => page.slug === pageSlug(specPage.path.replace(/^\/|\/$/g, ""))) ??
    pages[0]
  );
}

function rulesForPage(
  rules: RulesSections,
  page: PageV2 | undefined,
  prototype: PrototypePageInfo | undefined,
): RulesSection[] {
  if (!page) return rules.global;

  return (
    rules.byPage[page.id] ?? (prototype ? rules.byPage[prototype.slug] : undefined) ?? rules.global
  );
}

function copyCandidates(
  id: string,
  pageKey: string,
  pageId: string,
  section?: ContentSectionV2,
  rule?: RulesSection,
): string[] {
  return unique([
    section?.copyKey ?? "",
    rule?.copyKey ?? "",
    `pages.${pageKey}.sections.${id}`,
    `pages.${pageId}.sections.${id}`,
    `${pageKey}.sections.${id}`,
    `${pageId}.sections.${id}`,
    id,
  ]);
}

function resolveCopyKey(
  copy: Record<string, unknown>,
  section: ContentSectionV2,
  pageKey: string,
  pageId: string,
  rule?: RulesSection,
): string | undefined {
  if (rule?.copyKey && hasDirectVisibleText(copy, rule.copyKey)) return rule.copyKey;
  if (section.copyKey && hasDirectVisibleText(copy, section.copyKey)) return section.copyKey;

  return findVisibleCopyKey(copy, copyCandidates(section.id, pageKey, pageId, section, rule));
}

function reconcilePage(
  target: PageTarget,
  copy: Record<string, unknown>,
  warnings: string[],
  errors: string[],
): ContentSectionV2[] {
  const prototypeSections = target.prototype?.sections ?? [];
  const prototypeIds = new Set(prototypeSections);
  const rulesById = new Map(target.rules.map((rule) => [rule.id, rule]));
  const existingById = new Map(target.sections.map((section) => [section.id, section]));
  const result: ContentSectionV2[] = [];

  for (const section of target.sections) {
    const rule = rulesById.get(section.id);
    const inPrototype = prototypeIds.has(section.id);
    const { copy: inlineCopy, ...sectionWithoutInlineCopy } = section;
    const deterministic: ContentSectionV2 = {
      ...sectionWithoutInlineCopy,
      ...(rule ? { type: rule.type, order: rule.order } : {}),
      ...(target.prototype ? { source: target.prototype.file } : {}),
    };

    if (inlineCopy) {
      warnings.push(
        `Generated section "${section.id}" carries inline copy; v2 requires a copyKey and inline copy was ignored.`,
      );
    }

    const copyKey = resolveCopyKey(copy, deterministic, target.key, target.label, rule);
    if (copyKey) {
      result.push({ ...deterministic, copyKey });
      continue;
    }

    if (inPrototype) {
      errors.push(
        `Prototype section "${section.id}" in ${target.key} has no visible copy in prototype/copy.json.`,
      );
      result.push(deterministic);
      continue;
    }

    if (rule) {
      warnings.push(
        `rules.md section "${section.id}" has no visible copy in prototype/copy.json; omitted from ${target.key}.`,
      );
    } else {
      warnings.push(
        `Generated section "${section.id}" has no visible copy in prototype/copy.json; omitted from ${target.key}.`,
      );
    }
  }

  const expected = unique([...prototypeSections, ...target.rules.map((rule) => rule.id)]);

  for (const id of expected) {
    if (existingById.has(id)) continue;

    const rule = rulesById.get(id);
    const order = rule?.order ?? prototypeSections.indexOf(id);
    const type = rule?.type ?? id;
    const section: ContentSectionV2 = {
      id,
      type,
      order: order >= 0 ? order : 0,
      copyKey: rule?.copyKey ?? id,
      responsive: {},
      ...(target.prototype ? { source: target.prototype.file } : {}),
    };
    const copyKey = resolveCopyKey(copy, section, target.key, target.label, rule);

    if (!copyKey) {
      if (prototypeIds.has(id)) {
        errors.push(
          `Prototype section "${id}" in ${target.key} has no visible copy in prototype/copy.json.`,
        );
      } else {
        warnings.push(
          `rules.md section "${id}" has no visible copy in prototype/copy.json; omitted from ${target.key}.`,
        );
      }
      continue;
    }

    result.push({ ...section, copyKey });
  }

  return result
    .sort((first, second) => first.order - second.order)
    .map((section, order) => ({ ...section, order }));
}

function notFoundFor(
  spec: PageSpecV2,
  rulesNotFound: RulesNotFound | undefined,
  warnings: string[],
): PageSpecV2["notFound"] {
  const copy: Record<string, Record<string, string>> = {};
  const existing = spec.notFound?.copy ?? {};

  for (const locale of spec.project.locales) {
    const localized = rulesNotFound?.[locale] ?? rulesNotFound?.[spec.project.defaultLocale] ?? {};
    copy[locale] = { ...DEFAULT_NOT_FOUND_COPY, ...(existing[locale] ?? {}), ...localized };
  }

  if (!spec.notFound && !rulesNotFound) {
    warnings.push("rules.md does not define 404 copy; using the template default 404 content.");
  }

  return { copy };
}

export function completeGeneratedPageSpec(
  spec: PageSpecV2,
  prototype: PrototypePackageInput,
  rules: RulesSections,
  options: { hasNotFoundPage: boolean; rulesNotFound?: RulesNotFound },
): ReconcileResult {
  const next = cloneSpec(spec);
  const warnings: string[] = [];
  const errors: string[] = [];
  const pages = prototypePages(prototype);
  const targets: PageTarget[] = [];

  if (next.content.pages.length === 0) {
    const page = findPrototypePage(pages, undefined, prototype.entry);
    targets.push({
      key: page?.slug ?? pageSlug(prototype.entry) ?? "index",
      label: "content.sections",
      sections: next.content.sections,
      prototype: page,
      rules: rulesForPage(rules, undefined, page),
    });
  } else {
    for (const page of next.content.pages) {
      const prototypePage = findPrototypePage(pages, page, prototype.entry);
      targets.push({
        key: prototypePage?.slug ?? page.id,
        label: page.id,
        sections: page.sections,
        page,
        prototype: prototypePage,
        rules: rulesForPage(rules, page, prototypePage),
      });
    }
  }

  for (const target of targets) {
    target.sections.splice(
      0,
      target.sections.length,
      ...reconcilePage(target, prototype.copy, warnings, errors),
    );
  }

  if (options.hasNotFoundPage) {
    next.notFound = notFoundFor(next, options.rulesNotFound, warnings);
  }

  return {
    spec: next,
    warnings: unique(warnings),
    errors: unique(errors),
  };
}

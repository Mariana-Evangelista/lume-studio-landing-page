import { PageSpecSchema, PageSpecV2Schema, type PageSpec, type PageSpecV2 } from "../schemas";

export type NormalizePageSpecError = {
  path: string;
  message: string;
  code: string;
};

export type NormalizePageSpecResult =
  | {
      success: true;
      data: PageSpecV2;
      sourceVersion: 1 | 2;
    }
  | {
      success: false;
      errors: NormalizePageSpecError[];
    };

export const CANONICAL_INDEX_PAGE_ID = "index";
export const LEGACY_HOME_PAGE_ID = "home";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function canonicalPageId(id: string): string {
  return id === LEGACY_HOME_PAGE_ID ? CANONICAL_INDEX_PAGE_ID : id;
}

function canonicalSections<T extends { order: number }>(sections: readonly T[]): T[] {
  return [...sections]
    .sort((first, second) => first.order - second.order)
    .map((section, order) => ({ ...section, order }));
}

function canonicalSpec(spec: PageSpecV2): PageSpecV2 {
  return {
    ...spec,
    content: {
      sections: canonicalSections(spec.content.sections),
      pages: spec.content.pages.map((page) => ({
        ...page,
        id: canonicalPageId(page.id),
        sections: canonicalSections(page.sections),
      })),
    },
  };
}

function toErrors(
  issues: ReadonlyArray<{
    path: ReadonlyArray<PropertyKey>;
    message: string;
    code: string;
  }>,
): NormalizePageSpecError[] {
  return issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
    code: issue.code,
  }));
}

export function isPageSpecV2(input: unknown): boolean {
  if (!isRecord(input)) return false;
  if ("schemaVersion" in input) return true;
  if ("designReference" in input) return true;

  const project = input.project;
  return isRecord(project) && ("defaultLocale" in project || "locales" in project);
}

export function normalizePageSpecV1ToV2(spec: PageSpec): PageSpecV2 {
  const { project, visualReference, brand, assets, skills, content, ...shared } = spec;

  const defaultLocale = (project.language || "pt-BR").trim().toLowerCase();

  return {
    schemaVersion: 2,
    project: {
      id: project.id,
      name: project.name,
      siteType: project.siteType,
      baseUrl: project.baseUrl,
      defaultLocale,
      locales: [defaultLocale],
    },
    designReference: {
      type: "image",
      imagePath: visualReference.imagePath,
      viewport: visualReference.viewport,
      notes: visualReference.notes,
    },
    content: {
      sections: content.sections.map((section) => ({
        ...section,
      })),
      pages: content.pages.map((page) => ({
        ...page,
        sections: page.sections.map((section) => ({
          ...section,
        })),
      })),
    },
    media: [],
    behaviors: shared.behaviors,
    rules: [],
    libraries: shared.libraries,
    seo: shared.seo,
    notFound: shared.notFound,
    integrations: shared.integrations,
    deployment: {
      mode: "server",
      adapter: "node",
      prerender: [],
      pipeline: "none",
    },
    acceptance: shared.acceptance,
    legacy: {
      brand,
      assets,
      skills,
    },
  };
}

/**
 * Resolves the locale for a page path. Non-default locale prefixes win, so
 * `/pt-br/about/` belongs to `pt-br` while `/about/` belongs to the default.
 */
export function pageLocaleForPath(
  path: string,
  project: { defaultLocale: string; locales: readonly string[] },
): string {
  const match = project.locales
    .filter((locale) => locale !== project.defaultLocale)
    .find((locale) => path === `/${locale}` || path.startsWith(`/${locale}/`));

  return match ?? project.defaultLocale;
}

export function normalizePageSpec(input: unknown): NormalizePageSpecResult {
  if (isPageSpecV2(input)) {
    const parsed = PageSpecV2Schema.safeParse(input);
    if (!parsed.success) {
      return { success: false, errors: toErrors(parsed.error.issues) };
    }
    return { success: true, data: canonicalSpec(parsed.data), sourceVersion: 2 };
  }

  const parsedV1 = PageSpecSchema.safeParse(input);
  if (!parsedV1.success) {
    return { success: false, errors: toErrors(parsedV1.error.issues) };
  }

  const converted = normalizePageSpecV1ToV2(parsedV1.data);
  const parsedV2 = PageSpecV2Schema.safeParse(converted);
  if (!parsedV2.success) {
    return { success: false, errors: toErrors(parsedV2.error.issues) };
  }

  return { success: true, data: canonicalSpec(parsedV2.data), sourceVersion: 1 };
}

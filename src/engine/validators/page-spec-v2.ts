import { normalizePageSpec } from "../normalizers/page-spec-v2";
import type { PageSpecV2 } from "../schemas";

export type PageSpecV2ValidationError = {
  path: string;
  message: string;
  code: string;
};

export type PageSpecV2ValidationResult =
  | {
      success: true;
      data: PageSpecV2;
      sourceVersion: 1 | 2;
    }
  | {
      success: false;
      errors: PageSpecV2ValidationError[];
    };

function isLocaleRoute(route: string, locale: string): boolean {
  return route === `/${locale}` || route.startsWith(`/${locale}/`);
}

function findDuplicateSectionIds(
  sections: ReadonlyArray<{ id: string }>,
): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const section of sections) {
    if (seen.has(section.id)) {
      duplicates.add(section.id);
    }
    seen.add(section.id);
  }

  return [...duplicates];
}

export function validatePageSpecV2(input: unknown): PageSpecV2ValidationResult {
  const normalized = normalizePageSpec(input);
  if (!normalized.success) {
    return { success: false, errors: normalized.errors };
  }

  const { data, sourceVersion } = normalized;
  const errors: PageSpecV2ValidationError[] = [];
  const forbidden = new Set(data.libraries.forbidden);

  for (const lib of data.libraries.allowed) {
    if (forbidden.has(lib)) {
      errors.push({
        path: "libraries.allowed",
        message: `The library "${lib}" is listed in both allowed and forbidden.`,
        code: "library_overlap",
      });
    }
  }

  const duplicateTopLevelSections = findDuplicateSectionIds(
    data.content.sections,
  );
  for (const sectionId of duplicateTopLevelSections) {
    errors.push({
      path: "content.sections",
      message: `Duplicate section id "${sectionId}".`,
      code: "duplicate_section_id",
    });
  }

  const pageIds = new Set<string>();
  const pagePaths = new Set<string>();

  for (const [index, page] of data.content.pages.entries()) {
    if (pageIds.has(page.id)) {
      errors.push({
        path: `content.pages[${index}].id`,
        message: `Duplicate page id "${page.id}".`,
        code: "duplicate_page_id",
      });
    }
    pageIds.add(page.id);

    if (pagePaths.has(page.path)) {
      errors.push({
        path: `content.pages[${index}].path`,
        message: `Duplicate page path "${page.path}".`,
        code: "duplicate_page_path",
      });
    }
    pagePaths.add(page.path);

    if (!data.acceptance.routes.includes(page.path)) {
      errors.push({
        path: `content.pages[${index}].path`,
        message: `Page path "${page.path}" must be listed in acceptance.routes.`,
        code: "page_route_missing",
      });
    }

    const duplicatePageSections = findDuplicateSectionIds(page.sections);
    for (const sectionId of duplicatePageSections) {
      errors.push({
        path: `content.pages[${index}].sections`,
        message: `Duplicate section id "${sectionId}" in page "${page.id}".`,
        code: "duplicate_section_id",
      });
    }

    if (data.designReference.type === "prototype" && !page.source) {
      errors.push({
        path: `content.pages[${index}].source`,
        message: `Prototype page "${page.id}" must define source relative to the prototype artefacts root.`,
        code: "prototype_source_missing",
      });
    }
  }

  if (data.content.pages.length > 0 && data.project.siteType !== "institutional") {
    errors.push({
      path: "project.siteType",
      message: "project.siteType must be \"institutional\" when content.pages is defined.",
      code: "site_type_mismatch",
    });
  }

  if (data.project.siteType === "institutional" && data.content.pages.length === 0) {
    errors.push({
      path: "content.pages",
      message: "Institutional sites must define at least one page in content.pages.",
      code: "pages_missing",
    });
  }

  if (
    data.content.pages.length > 0 &&
    !data.content.pages.some((page) => page.path === "/")
  ) {
    errors.push({
      path: "content.pages",
      message: "Institutional sites must include a page with path \"/\".",
      code: "home_page_missing",
    });
  }

  const routes = new Set<string>();
  for (const [index, route] of data.acceptance.routes.entries()) {
    if (!route.startsWith("/")) {
      errors.push({
        path: `acceptance.routes[${index}]`,
        message: `Route "${route}" must start with "/".`,
        code: "route_invalid",
      });
    }

    if (routes.has(route)) {
      errors.push({
        path: `acceptance.routes[${index}]`,
        message: `Duplicate route "${route}".`,
        code: "duplicate_route",
      });
    }
    routes.add(route);
  }

  const { defaultLocale, locales } = data.project;

  if (!locales.includes(defaultLocale)) {
    errors.push({
      path: "project.locales",
      message: `project.locales must include defaultLocale "${defaultLocale}".`,
      code: "default_locale_missing",
    });
  }

  if (new Set(locales).size !== locales.length) {
    errors.push({
      path: "project.locales",
      message: "project.locales must not contain duplicates.",
      code: "duplicate_locale",
    });
  }

  if (locales.length === 1) {
    for (const [index, route] of data.acceptance.routes.entries()) {
      if (isLocaleRoute(route, defaultLocale)) {
        errors.push({
          path: `acceptance.routes[${index}]`,
          message: `Single-locale sites must not prefix routes with the default locale "${defaultLocale}".`,
          code: "locale_route_forbidden",
        });
      }
    }
  } else {
    for (const [index, route] of data.acceptance.routes.entries()) {
      if (isLocaleRoute(route, defaultLocale)) {
        errors.push({
          path: `acceptance.routes[${index}]`,
          message: `The default locale "${defaultLocale}" must not be prefixed in routes.`,
          code: "default_locale_prefix_forbidden",
        });
      }
    }

    for (const locale of locales) {
      if (locale === defaultLocale) continue;

      if (!data.acceptance.routes.some((route) => isLocaleRoute(route, locale))) {
        errors.push({
          path: "acceptance.routes",
          message: `Multi-locale site is missing a route for locale "${locale}".`,
          code: "locale_route_missing",
        });
      }
    }
  }

  const allowedLibraries = new Set(data.libraries.allowed);
  const sanityEnabled = Boolean(data.integrations.sanity);

  if (sanityEnabled && !allowedLibraries.has("@sanity/client")) {
    errors.push({
      path: "libraries.allowed",
      message: "Sanity integration requires \"@sanity/client\" in libraries.allowed.",
      code: "sanity_library_missing",
    });
  }

  if (!sanityEnabled && allowedLibraries.has("@sanity/client")) {
    errors.push({
      path: "integrations.sanity",
      message: "Declare integrations.sanity in the PageSpec before adding Sanity dependencies.",
      code: "sanity_not_requested",
    });
  }

  return errors.length === 0
    ? { success: true, data, sourceVersion }
    : { success: false, errors };
}

export function parsePageSpecV2OrThrow(input: unknown): PageSpecV2 {
  const result = validatePageSpecV2(input);
  if (!result.success) {
    const summary = result.errors
      .map((error) => `- [${error.path}] ${error.message}`)
      .join("\n");
    throw new Error(`PageSpec v2 inválido:\n${summary}`);
  }
  return result.data;
}

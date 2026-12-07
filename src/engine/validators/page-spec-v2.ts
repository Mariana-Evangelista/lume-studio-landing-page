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

function findDuplicateSectionIds(sections: ReadonlyArray<{ id: string }>): string[] {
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

  const duplicateTopLevelSections = findDuplicateSectionIds(data.content.sections);
  for (const sectionId of duplicateTopLevelSections) {
    errors.push({
      path: "content.sections",
      message: `Duplicate section id "${sectionId}".`,
      code: "duplicate_section_id",
    });
  }

  const pageSections = new Map<string, Set<string>>();
  if (data.content.pages.length > 0) {
    for (const page of data.content.pages) {
      pageSections.set(page.id, new Set(page.sections.map((section) => section.id)));
    }
  } else {
    pageSections.set(
      "index",
      new Set(data.content.sections.map((section) => section.id)),
    );
  }

  const mediaIds = new Set<string>();
  const mediaSlots = new Set<string>();
  for (const [index, asset] of data.media.entries()) {
    const path = `media[${index}]`;
    if (mediaIds.has(asset.id)) {
      errors.push({
        path: `${path}.id`,
        message: `Duplicate media id "${asset.id}".`,
        code: "duplicate_media_id",
      });
    }
    mediaIds.add(asset.id);

    const slot = `${asset.pageId}.${asset.sectionId}.${asset.field}`;
    if (mediaSlots.has(slot)) {
      errors.push({
        path,
        message: `Media slot "${slot}" is declared more than once.`,
        code: "duplicate_media_slot",
      });
    }
    mediaSlots.add(slot);

    if (!pageSections.get(asset.pageId)?.has(asset.sectionId)) {
      errors.push({
        path,
        message: `Media "${asset.id}" targets unknown page/section "${asset.pageId}:${asset.sectionId}".`,
        code: "media_section_missing",
      });
    }

    const sanityEnabled = Boolean(data.integrations.sanity);
    if (sanityEnabled && asset.editable) {
      const expected = `src/assets/sanity/defaults/${asset.pageId}/${asset.sectionId}/`;
      if (!asset.source.replaceAll("\\", "/").startsWith(expected)) {
        errors.push({
          path: `${path}.source`,
          message: `Editable media "${asset.id}" must live under ${expected}.`,
          code: "media_editable_source",
        });
      }
      if (asset.kind === "video" && data.integrations.sanity?.media.video !== true) {
        errors.push({
          path,
          message: `Editable video "${asset.id}" requires integrations.sanity.media.video: true.`,
          code: "media_video_disabled",
        });
      }
    }

    if (!asset.editable) {
      const source = asset.source.replaceAll("\\", "/");
      const sectionSource = `src/assets/${asset.sectionId}/`;
      if (!source.startsWith(sectionSource) && !source.startsWith("src/assets/shared/")) {
        errors.push({
          path: `${path}.source`,
          message: `Non-editable media "${asset.id}" must live under ${sectionSource} or src/assets/shared/.`,
          code: "media_code_source",
        });
      }
    }

    if (asset.decorative) {
      if (asset.alt !== "") {
        errors.push({
          path: `${path}.alt`,
          message: `Decorative media "${asset.id}" must have an empty alt.`,
          code: "media_decorative_alt",
        });
      }
    } else if (asset.editable) {
      if (asset.alt.trim().length === 0) {
        errors.push({
          path: `${path}.alt`,
          message: `Editable media "${asset.id}" requires a non-empty alt.`,
          code: "media_alt_missing",
        });
      } else if (asset.alt.length > 160 || /[<>]/.test(asset.alt)) {
        errors.push({
          path: `${path}.alt`,
          message: `Media "${asset.id}" alt must be at most 160 characters and contain no HTML.`,
          code: "media_alt_invalid",
        });
      }
    }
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
        message: `Prototype page "${page.id}" must define source relative to the prototype root.`,
        code: "prototype_source_missing",
      });
    }
  }

  if (data.content.pages.length > 0 && data.project.siteType !== "institutional") {
    errors.push({
      path: "project.siteType",
      message: 'project.siteType must be "institutional" when content.pages is defined.',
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

  if (data.content.pages.length > 0 && !data.content.pages.some((page) => page.path === "/")) {
    errors.push({
      path: "content.pages",
      message: 'Institutional sites must include a page with path "/".',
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

  if (sanityEnabled && data.integrations.sanity?.preview.mode === "off") {
    errors.push({
      path: "integrations.sanity.preview.mode",
      message: 'Sanity requires preview mode "on-demand"; "build" is only for static hosts.',
      code: "sanity_preview_off",
    });
  }

  if (sanityEnabled && !allowedLibraries.has("@sanity/client")) {
    errors.push({
      path: "libraries.allowed",
      message: 'Sanity integration requires "@sanity/client" in libraries.allowed.',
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

  return errors.length === 0 ? { success: true, data, sourceVersion } : { success: false, errors };
}

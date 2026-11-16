import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { PageSpecSchema, type PageSpec } from "../schemas/page-spec";

export type PageSpecValidationError = {
  path: string;
  message: string;
  code: string;
};

export type ValidatePageSpecOptions = {
  assetsBaseDir?: string;
};

export type PageSpecValidationResult =
  | { success: true; data: PageSpec }
  | { success: false; errors: PageSpecValidationError[] };

export function validatePageSpec(
  input: unknown,
  options: ValidatePageSpecOptions = {},
): PageSpecValidationResult {
  const result = PageSpecSchema.safeParse(input);
  if (!result.success) {
    return {
      success: false,
      errors: result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    };
  }

  const data = result.data;
  const errors: PageSpecValidationError[] = [];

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

  if (options.assetsBaseDir) {
    data.assets.forEach((asset, index) => {
      const absolutePath = resolve(options.assetsBaseDir!, asset.path);

      if (!existsSync(absolutePath)) {
        errors.push({
          path: `assets[${index}].path`,
          message: `Asset not found: "${absolutePath}".`,
          code: "asset_not_found",
        });
      }
    });
  }

  return errors.length === 0
    ? { success: true, data }
    : { success: false, errors };
}

export function parsePageSpecOrThrow(input: unknown): PageSpec {
  const result = validatePageSpec(input);
  if (!result.success) {
    const summary = result.errors
      .map((e) => `- [${e.path}] ${e.message}`)
      .join("\n");
    throw new Error(`PageSpec inválido:\n${summary}`);
  }
  return result.data;
}
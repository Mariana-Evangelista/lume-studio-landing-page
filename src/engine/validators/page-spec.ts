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

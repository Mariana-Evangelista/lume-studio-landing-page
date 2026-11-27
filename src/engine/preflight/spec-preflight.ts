import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizePageSpec } from "../normalizers/page-spec-v2";
import type { PageSpecV2 } from "../schemas";
import { validatePageSpecV2 } from "../validators/page-spec-v2";
import { validateSpecAssets } from "../validators/spec-assets";
import type { PreflightError } from "./types";

export const PAGE_SPEC_FILE = "page-spec.json";

type SpecIssue = {
  path: string;
  message: string;
  code: string;
};

function formatIssues(issues: readonly SpecIssue[]): string {
  return issues.map((issue) => `[${issue.path || "page-spec"}] ${issue.message}`).join("\n");
}

function invalidSpec(detail: string): PreflightError {
  return {
    code: "page_spec_invalid",
    message: `PageSpec v2 validation failed. Fix ${PAGE_SPEC_FILE} before running the engine.`,
    detail,
  };
}

export async function loadPageSpec(
  cwd: string,
): Promise<{ pageSpec?: PageSpecV2; errors: PreflightError[] }> {
  let raw: unknown;

  try {
    raw = JSON.parse(await readFile(join(cwd, PAGE_SPEC_FILE), "utf8"));
  } catch (error) {
    return {
      errors: [
        {
          code: "page_spec_unreadable",
          message: `Could not read ${PAGE_SPEC_FILE}. Create it at the repository root before running the engine.`,
          detail: error instanceof Error ? error.message : String(error),
        },
      ],
    };
  }

  const normalized = normalizePageSpec(raw);
  if (!normalized.success) {
    return { errors: [invalidSpec(formatIssues(normalized.errors))] };
  }

  const validated = validatePageSpecV2(normalized.data);
  if (!validated.success) {
    return { errors: [invalidSpec(formatIssues(validated.errors))] };
  }

  const assetIssues = validateSpecAssets(validated.data, cwd);
  if (assetIssues.length > 0) {
    return {
      errors: [
        {
          code: "page_spec_assets_invalid",
          message: `PageSpec assets are invalid. Fix ${PAGE_SPEC_FILE} before running the engine.`,
          detail: assetIssues.map((issue) => `[${issue.path}] ${issue.message}`).join("\n"),
        },
      ],
    };
  }

  return { pageSpec: validated.data, errors: [] };
}

import { existsSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { PageSpecV2 } from "../schemas";

export type SpecAssetIssue = {
  path: string;
  message: string;
  code: string;
};

function isInside(root: string, candidate: string): boolean {
  const path = relative(root, candidate);
  return path.length > 0 && !path.startsWith("..") && !isAbsolute(path);
}

function isRemote(value: string): boolean {
  return /^(?:https?:)?\/\//i.test(value) || value.startsWith("data:");
}

function legacyAssetPaths(spec: PageSpecV2): string[] {
  const assets = spec.legacy?.assets;
  if (!Array.isArray(assets)) return [];

  return assets.flatMap((asset) => {
    if (typeof asset !== "object" || asset === null) return [];
    const path = (asset as { path?: unknown }).path;
    return typeof path === "string" && path.length > 0 ? [path] : [];
  });
}

/**
 * Validates that every asset the PageSpec names exists before a worktree is
 * created. Fonts are owned by the prototype when the reference is a prototype.
 */
export function validateSpecAssets(spec: PageSpecV2, root = process.cwd()): SpecAssetIssue[] {
  const issues: SpecAssetIssue[] = [];
  const reference = spec.designReference;

  if (reference.type === "image" && !existsSync(join(root, reference.imagePath))) {
    issues.push({
      path: "designReference.imagePath",
      message: `Design reference image "${reference.imagePath}" does not exist.`,
      code: "design_image_missing",
    });
  }

  if (reference.type === "prototype") {
    const prototypeRoot = resolve(root, reference.root);

    for (const font of reference.fonts) {
      if (font.source === "remote") {
        issues.push({
          path: `designReference.fonts.${font.family}`,
          message: `Remote font "${font.family}" must be localized before the worktree is created. Run npm run page-spec:generate to download it.`,
          code: "font_not_localized",
        });
        continue;
      }

      if (font.source !== "local") continue;

      if (font.files.length === 0) {
        issues.push({
          path: `designReference.fonts.${font.family}.files`,
          message: `Local font "${font.family}" declares no font files.`,
          code: "font_files_missing",
        });
        continue;
      }

      for (const file of font.files) {
        const normalized = file.replaceAll("\\", "/").replace(/^\/+/, "");
        const absolute =
          normalized.startsWith("public/") || normalized.startsWith(".workflow/")
            ? resolve(root, normalized)
            : resolve(prototypeRoot, normalized);
        const boundary = normalized.startsWith("public/") || normalized.startsWith(".workflow/")
          ? resolve(root)
          : prototypeRoot;

        if (!isInside(boundary, absolute) && absolute !== boundary) {
          issues.push({
            path: `designReference.fonts.${font.family}.files`,
            message: `Font file "${file}" escapes its root.`,
            code: "font_file_outside_root",
          });
          continue;
        }

        if (!existsSync(absolute)) {
          const cacheFallback = normalized.startsWith("public/fonts/")
            ? join(root, ".workflow", "fonts-cache", normalized.slice("public/fonts/".length))
            : normalized.startsWith(".workflow/fonts-cache/")
              ? absolute
              : undefined;
          if (cacheFallback && existsSync(cacheFallback)) continue;

          issues.push({
            path: `designReference.fonts.${font.family}.files`,
            message: `Font file "${file}" for "${font.family}" does not exist.`,
            code: "font_file_missing",
          });
        }
      }
    }
  }

  for (const assetPath of legacyAssetPaths(spec)) {
    if (isRemote(assetPath)) continue;
    if (!existsSync(join(root, assetPath))) {
      issues.push({
        path: "legacy.assets",
        message: `Asset "${assetPath}" does not exist.`,
        code: "asset_not_found",
      });
    }
  }

  return issues;
}

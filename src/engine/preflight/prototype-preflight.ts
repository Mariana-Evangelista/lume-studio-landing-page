import { existsSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import {
  resolvePrototypeCopy,
  validatePrototypePackage,
} from "../../../scripts/design/prototype-package";
import type { PageSpecV2 } from "../schemas";
import type { PreflightError, PreflightWarning } from "./types";

function toPosix(value: string): string {
  return value.replaceAll("\\", "/");
}

function isInside(root: string, candidate: string): boolean {
  const path = relative(root, candidate);
  return path.length > 0 && !path.startsWith("..") && !isAbsolute(path);
}

export function checkPrototypeInputs(
  pageSpec: PageSpecV2,
  cwd: string,
): { errors: PreflightError[]; warnings: PreflightWarning[] } {
  const errors: PreflightError[] = [];
  const warnings: PreflightWarning[] = [];
  const reference = pageSpec.designReference;

  if (reference.type === "image") {
    if (!existsSync(join(cwd, reference.imagePath))) {
      errors.push({
        code: "design_image_missing",
        message: `Design reference image "${reference.imagePath}" does not exist.`,
        detail: "Add the image or update designReference.imagePath in page-spec.json.",
      });
    }
    return { errors, warnings };
  }

  const root = join(cwd, reference.root);
  const verification = validatePrototypePackage(root, {
    entry: reference.entry,
    copy: reference.copy,
    report: reference.report,
    screenshots: reference.screenshots,
    requireScreenshots: true,
  });

  warnings.push(
    ...verification.warnings.map((message) => ({
      code: "prototype_warning",
      message,
    })),
  );

  if (!verification.success) {
    errors.push({
      code: "prototype_package_invalid",
      message: `Prototype package at "${reference.root}" is invalid.`,
      detail: verification.errors
        .map((error) => `[${error.code}] ${error.path}: ${error.message}`)
        .join("\n"),
    });
    return { errors, warnings };
  }

  if (verification.copy) {
    const resolution = resolvePrototypeCopy(verification.copy, {
      locales: pageSpec.project.locales,
      defaultLocale: pageSpec.project.defaultLocale,
    });

    warnings.push(
      ...resolution.warnings.map((message) => ({
        code: "prototype_copy_warning",
        message,
      })),
    );
    errors.push(
      ...resolution.errors.map((error) => ({
        code: error.code,
        message: `Prototype copy is invalid: ${error.path}: ${error.message}`,
        detail: `Provide copy for every project locale in ${toPosix(join(reference.root, reference.copy))}.`,
      })),
    );
  }

  const viewportNames = new Set<string>();
  for (const viewport of reference.viewports ?? []) {
    if (viewportNames.has(viewport.name)) {
      errors.push({
        code: "duplicate_viewport",
        message: `Design reference viewport "${viewport.name}" is declared more than once.`,
        detail: "Use one unique name per viewport in designReference.viewports.",
      });
    }
    viewportNames.add(viewport.name);
  }

  const artefactsRoot = resolve(root, "artefacts");
  for (const page of pageSpec.content.pages) {
    if (!page.source) continue;

    const sourcePath = resolve(artefactsRoot, page.source);
    if (!isInside(artefactsRoot, sourcePath)) {
      errors.push({
        code: "prototype_page_source_outside_root",
        message: `Prototype source "${page.source}" for page "${page.id}" escapes the artefacts directory.`,
        detail: "Use a source path relative to the prototype artefacts root.",
      });
      continue;
    }

    if (!existsSync(sourcePath)) {
      errors.push({
        code: "prototype_page_source_missing",
        message: `Prototype source "${page.source}" for page "${page.id}" does not exist.`,
        detail: `Expected ${toPosix(join(reference.root, "artefacts", page.source))}.`,
      });
    }
  }

  return { errors, warnings };
}

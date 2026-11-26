import { copyFile, mkdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { extractDesignManifest } from "../../../../scripts/design/extract-manifest";
import {
  validatePrototypeMarkup,
  type PrototypeMarkupError,
} from "../../../../scripts/design/prototype-markup";
import { validatePrototypePackage } from "../../../../scripts/design/prototype-package";
import { EngineFailureError } from "../../../engine/failures/failure";
import type { PageSpecV2 } from "../../../engine/schemas";
import { DESIGN_MANIFESTS_DIR, LEGACY_DESIGN_MANIFEST_PATH } from "./visual-gate-plan";

export const PROTOTYPE_SCREENSHOTS_DIR = ".workflow/prototype-screenshots";

export type DesignManifestTarget = {
  pageId: string;
  /** Entry path relative to the prototype root, for example `about.html`. */
  entry: string;
  manifestPath: string;
  screenshotDir: string;
};

export type DesignManifestResult = {
  targets: DesignManifestTarget[];
  legacyManifestPath?: string;
  warnings: string[];
};

function cleanRelative(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

/**
 * Builds one manifest target per prototype page. A spec without `content.pages`
 * keeps the legacy single-page behavior.
 */
export function planDesignManifests(spec: PageSpecV2): DesignManifestTarget[] {
  if (spec.designReference.type !== "prototype") return [];

  const missingSources = spec.content.pages.filter((page) => !page.source).map((page) => page.id);
  if (missingSources.length > 0) {
    throw new EngineFailureError({
      gate: "page-spec",
      summary: `Pages must declare a prototype source: ${missingSources.join(", ")}.`,
    });
  }

  const entries =
    spec.content.pages.length > 0
      ? spec.content.pages.map((page) => ({
          pageId: page.id,
          entry: cleanRelative(page.source!),
        }))
      : [{ pageId: "home", entry: spec.designReference.entry }];

  return entries.map((entry) => ({
    ...entry,
    manifestPath: `${DESIGN_MANIFESTS_DIR}/${entry.pageId}.json`,
    screenshotDir: `${PROTOTYPE_SCREENSHOTS_DIR}/${entry.pageId}`,
  }));
}

export function shouldWriteLegacyManifest(targets: DesignManifestTarget[]): boolean {
  return targets.length === 1;
}

function formatPackageErrors(
  errors: ReadonlyArray<{ path: string; message: string; code: string }>,
): string {
  return errors.map((error) => `[${error.code}] ${error.path}: ${error.message}`).join("\n");
}

export type GenerateDesignManifestsOptions = {
  /** Directory that receives `.workflow/*`; defaults to the process cwd. */
  cwd?: string;
  /** Overrides `designReference.root` (absolute or relative to cwd). */
  prototypeRoot?: string;
};

function sectionIdsForPage(spec: PageSpecV2, pageId: string): string[] {
  if (spec.content.pages.length === 0) {
    return spec.content.sections.map((section) => section.id);
  }

  const page = spec.content.pages.find((candidate) => candidate.id === pageId);
  return page ? page.sections.map((section) => section.id) : [];
}

async function collectMarkupErrors(
  spec: PageSpecV2,
  root: string,
  targets: readonly DesignManifestTarget[],
): Promise<PrototypeMarkupError[]> {
  const errors: PrototypeMarkupError[] = [];

  for (const target of targets) {
    let html: string;
    try {
      html = await readFile(join(root, target.entry), "utf8");
    } catch {
      errors.push({
        path: target.entry,
        message: "prototype entry HTML is required",
        code: "entry_missing",
      });
      continue;
    }

    errors.push(
      ...validatePrototypeMarkup(html, sectionIdsForPage(spec, target.pageId), target.entry),
    );
  }

  return errors;
}

/**
 * Verifies the prototype package once, then extracts one manifest per page and
 * captures its screenshots under `.workflow/prototype-screenshots/<pageId>/`.
 */
export async function generateDesignManifests(
  spec: PageSpecV2,
  options: GenerateDesignManifestsOptions = {},
): Promise<DesignManifestResult> {
  if (spec.designReference.type !== "prototype") {
    return { targets: [], warnings: [] };
  }

  const cwd = resolve(options.cwd ?? process.cwd());
  const root = options.prototypeRoot
    ? isAbsolute(options.prototypeRoot)
      ? options.prototypeRoot
      : join(cwd, options.prototypeRoot)
    : join(cwd, spec.designReference.root);

  const targets = planDesignManifests(spec);
  const verification = validatePrototypePackage(root, {
    entry: spec.designReference.entry,
    requireScreenshots: true,
    locales: spec.project.locales,
    defaultLocale: spec.project.defaultLocale,
  });

  if (!verification.success) {
    throw new Error(`Prototype package is invalid:\n${formatPackageErrors(verification.errors)}`);
  }

  const markupErrors = await collectMarkupErrors(spec, root, targets);
  if (markupErrors.length > 0) {
    throw new Error(`Prototype markup is invalid:\n${formatPackageErrors(markupErrors)}`);
  }

  for (const target of targets) {
    const screenshotDir = join(cwd, target.screenshotDir);
    const outputPath = join(cwd, target.manifestPath);
    await mkdir(dirname(outputPath), { recursive: true });
    await mkdir(screenshotDir, { recursive: true });

    await extractDesignManifest({
      root,
      entry: target.entry,
      pageId: target.pageId,
      viewports: spec.designReference.viewports,
      outputPath,
      captureScreenshots: true,
      screenshotDir,
    });
  }

  let legacyManifestPath: string | undefined;
  if (shouldWriteLegacyManifest(targets)) {
    legacyManifestPath = LEGACY_DESIGN_MANIFEST_PATH;
    const destination = join(cwd, legacyManifestPath);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(join(cwd, targets[0]!.manifestPath), destination);
  }

  return { targets, legacyManifestPath, warnings: verification.warnings };
}

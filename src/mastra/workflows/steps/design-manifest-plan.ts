import { copyFile, mkdir } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { extractDesignManifest } from "../../../../scripts/design/extract-manifest";
import { validatePrototypePackage } from "../../../../scripts/design/prototype-package";
import type { PageSpecV2 } from "../../../engine/schemas";
import {
  DESIGN_MANIFESTS_DIR,
  LEGACY_DESIGN_MANIFEST_PATH,
} from "./visual-gate-plan";

export const PROTOTYPE_SCREENSHOTS_DIR = ".workflow/prototype-screenshots";

export type DesignManifestTarget = {
  pageId: string;
  /** Entry path relative to the prototype root, for example `artefacts/about.html`. */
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

function artefactEntry(source: string): string {
  return `artefacts/${cleanRelative(source)}`;
}

/**
 * Builds one manifest target per prototype page. A spec without `content.pages`
 * keeps the legacy single-page behavior.
 */
export function planDesignManifests(spec: PageSpecV2): DesignManifestTarget[] {
  if (spec.designReference.type !== "prototype") return [];

  const pages = spec.content.pages.filter((page) => Boolean(page.source));
  const entries =
    pages.length > 0
      ? pages.map((page) => ({ pageId: page.id, entry: artefactEntry(page.source!) }))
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

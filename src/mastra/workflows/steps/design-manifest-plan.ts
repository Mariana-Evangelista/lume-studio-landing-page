import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { extractDesignManifest } from "../../../../scripts/design/extract-manifest";
import {
  validatePrototypeMarkup,
  type PrototypeMarkupError,
} from "../../../../scripts/design/prototype-markup";
import { validatePrototypePackage } from "../../../../scripts/design/prototype-package";
import { EngineFailureError } from "../../../engine/failures/failure";
import { CANONICAL_INDEX_PAGE_ID } from "../../../engine/normalizers/page-spec-v2";
import {
  DesignManifestSchema,
  type ContentSectionV2,
  type DesignManifest,
  type PageSpecV2,
} from "../../../engine/schemas";
import { DESIGN_MANIFESTS_DIR } from "./visual-gate-plan";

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
      : [{ pageId: CANONICAL_INDEX_PAGE_ID, entry: spec.designReference.entry }];

  return entries.map((entry) => ({
    ...entry,
    manifestPath: `${DESIGN_MANIFESTS_DIR}/${entry.pageId}.json`,
    screenshotDir: `${PROTOTYPE_SCREENSHOTS_DIR}/${entry.pageId}`,
  }));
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

export function sectionsForPage(spec: PageSpecV2, pageId: string): ContentSectionV2[] {
  if (spec.content.pages.length === 0) {
    return [...spec.content.sections].sort((first, second) => first.order - second.order);
  }

  const page = spec.content.pages.find((candidate) => candidate.id === pageId);
  return page ? [...page.sections].sort((first, second) => first.order - second.order) : [];
}

/**
 * Adds the PageSpec copy keys and fonts to a freshly extracted manifest. The
 * manifest stays the visual source of truth while the PageSpec owns section
 * identity and copy ownership.
 */
export function enrichDesignManifest(
  manifest: DesignManifest,
  sections: readonly ContentSectionV2[],
  fonts: DesignManifest["fonts"],
): DesignManifest {
  const byId = new Map(manifest.sections.map((section) => [section.id, section]));

  return {
    ...manifest,
    fonts,
    sections: sections.flatMap((specSection) => {
      const section = byId.get(specSection.id);
      if (!section) return [];
      const copyKeys = [...section.copyKeys];
      if (specSection.copyKey && !copyKeys.includes(specSection.copyKey)) {
        copyKeys.push(specSection.copyKey);
      }
      return [{ ...section, copyKeys }];
    }),
  };
}

export function validateManifestAgainstSpec(
  manifest: DesignManifest,
  sections: readonly ContentSectionV2[],
): string[] {
  const issues: string[] = [];
  const expectedIds = sections.map((section) => section.id);
  const actualIds = manifest.sections.map((section) => section.id);

  if (expectedIds.join(",") !== actualIds.join(",")) {
    issues.push(
      `Manifest sections [${actualIds.join(", ")}] do not match PageSpec sections [${expectedIds.join(", ")}] in order.`,
    );
  }

  const byId = new Map(manifest.sections.map((section) => [section.id, section]));
  for (const section of sections) {
    if (!section.copyKey) continue;
    const manifestSection = byId.get(section.id);
    if (!manifestSection) continue;
    if (!manifestSection.copyKeys.includes(section.copyKey)) {
      issues.push(
        `Manifest section "${section.id}" is missing PageSpec copy key "${section.copyKey}".`,
      );
    }
  }

  return issues;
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

    const extracted = DesignManifestSchema.parse(
      JSON.parse(await readFile(outputPath, "utf8")),
    );
    const enriched = enrichDesignManifest(
      extracted,
      sectionsForPage(spec, target.pageId),
      spec.designReference.fonts,
    );
    const issues = validateManifestAgainstSpec(
      enriched,
      sectionsForPage(spec, target.pageId),
    );
    if (issues.length > 0) {
      throw new Error(
        `Design manifest for page "${target.pageId}" does not match the PageSpec:\n${issues
          .map((issue) => `- ${issue}`)
          .join("\n")}`,
      );
    }

    await writeFile(outputPath, `${JSON.stringify(enriched, null, 2)}\n`, "utf8");
  }

  if (targets.some((target) => target.pageId === CANONICAL_INDEX_PAGE_ID)) {
    await rm(join(cwd, DESIGN_MANIFESTS_DIR, "home.json"), { force: true });
  }

  return { targets, warnings: verification.warnings };
}

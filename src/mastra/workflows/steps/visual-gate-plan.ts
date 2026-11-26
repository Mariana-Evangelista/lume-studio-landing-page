import { existsSync } from "node:fs";
import { join, posix } from "node:path";
import type {
  ContentSectionV2,
  DesignManifest,
  ManifestSection,
  NamedViewport,
  PageSpecV2,
} from "../../../engine/schemas";

export type GateBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const DESIGN_MANIFESTS_DIR = ".workflow/design-manifests";
export const LEGACY_DESIGN_MANIFEST_PATH = ".workflow/design-manifest.json";

export function pageDesignManifestPath(pageId: string): string {
  return `${DESIGN_MANIFESTS_DIR}/${pageId}.json`;
}

/**
 * Picks the manifest for a task's page, falling back to the legacy single-page
 * manifest. When nothing exists yet, returns the path that would be expected so
 * warnings point at the right file.
 */
export function selectDesignManifestPath(
  worktreePath: string,
  pageId?: string,
): string {
  if (pageId) {
    const pagePath = pageDesignManifestPath(pageId);
    if (existsSync(join(worktreePath, pagePath))) return pagePath;
    if (pageId !== "home") return pagePath;
  }

  if (existsSync(join(worktreePath, LEGACY_DESIGN_MANIFEST_PATH))) {
    return LEGACY_DESIGN_MANIFEST_PATH;
  }

  return pageId ? pageDesignManifestPath(pageId) : LEGACY_DESIGN_MANIFEST_PATH;
}

/** Like `selectDesignManifestPath`, but only returns a path that exists. */
export function resolveDesignManifestPath(
  worktreePath: string,
  pageId?: string,
): string | undefined {
  const selected = selectDesignManifestPath(worktreePath, pageId);
  return existsSync(join(worktreePath, selected)) ? selected : undefined;
}

/** Mirrors `scripts/design/extract-manifest.ts` defaults. */
export const DEFAULT_GATE_VIEWPORTS: NamedViewport[] = [
  { name: "desktop", width: 1440, height: 1024, deviceScaleFactor: 1, isMobile: false },
  { name: "laptop", width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false },
  { name: "tablet", width: 768, height: 1024, deviceScaleFactor: 1, isMobile: false },
  { name: "mobile", width: 375, height: 812, deviceScaleFactor: 1, isMobile: true },
];

export type VisualReferenceMode =
  | { mode: "prototype"; reference: Extract<PageSpecV2["designReference"], { type: "prototype" }> }
  | { mode: "image"; reference: Extract<PageSpecV2["designReference"], { type: "image" }> };

export function resolveVisualReferenceMode(pageSpec: PageSpecV2): VisualReferenceMode {
  return pageSpec.designReference.type === "prototype"
    ? { mode: "prototype", reference: pageSpec.designReference }
    : { mode: "image", reference: pageSpec.designReference };
}

export function resolveGateViewports(
  pageSpec: PageSpecV2,
  manifest?: DesignManifest,
): NamedViewport[] {
  if (pageSpec.designReference.type === "image") {
    return [
      {
        name: "reference",
        width: pageSpec.designReference.viewport.width,
        height: pageSpec.designReference.viewport.height,
        deviceScaleFactor: 1,
        isMobile: false,
      },
    ];
  }

  const referenceViewports = pageSpec.designReference.viewports;
  const viewports =
    referenceViewports && referenceViewports.length > 0
      ? referenceViewports
      : manifest && manifest.viewports.length > 0
        ? manifest.viewports
        : DEFAULT_GATE_VIEWPORTS;

  return viewports.map((viewport) => ({ ...viewport }));
}

export function resolveTargetPage(pageSpec: PageSpecV2, pageId?: string) {
  return pageId
    ? (pageSpec.content.pages ?? []).find((page) => page.id === pageId)
    : undefined;
}

export function resolveTargetSections(
  pageSpec: PageSpecV2,
  pageId?: string,
): ContentSectionV2[] {
  const page = resolveTargetPage(pageSpec, pageId);
  return page ? page.sections : (pageSpec.content.sections ?? []);
}

export function resolveTargetSection(
  pageSpec: PageSpecV2,
  pageId: string | undefined,
  sectionId: string,
): ContentSectionV2 | undefined {
  return resolveTargetSections(pageSpec, pageId).find(
    (section) => section.id === sectionId,
  );
}

export function resolveManifestSection(
  manifest: DesignManifest | undefined,
  pageId: string,
  sectionId: string,
): ManifestSection | undefined {
  if (!manifest) return undefined;

  return (
    manifest.sections.find((section) => section.id === sectionId) ??
    manifest.sections.find((section) => section.id === `${pageId}--${sectionId}`) ??
    manifest.sections.find((section) => section.id.endsWith(`--${sectionId}`))
  );
}

function cleanRelative(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

function cleanRoot(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
}

/**
 * Screenshot entries written by `design:capture` are relative to the prototype
 * root, while hand-authored manifests often use the worktree-relative form
 * (`prototype/screenshots/...`). Accept both.
 */
function worktreePathsFor(root: string, rawPath: string): string[] {
  const path = cleanRelative(rawPath);
  const prototypeRoot = cleanRoot(root);
  if (path === prototypeRoot || path.startsWith(`${prototypeRoot}/`)) {
    return [path];
  }
  return [posix.join(prototypeRoot, path), path];
}

export type VisualScreenshotCandidate = {
  relativePath: string;
  source: "manifest-section" | "page-section" | "page-full" | "legacy-image";
  crop?: GateBox;
};

export type ScreenshotCandidateInput = {
  pageSpec: PageSpecV2;
  manifest?: DesignManifest;
  pageId?: string;
  sectionId: string;
  viewport: NamedViewport;
};

export type ResolvedScreenshot = VisualScreenshotCandidate & {
  absolutePath: string;
};

export function resolveExistingScreenshot(
  worktreePath: string,
  candidates: VisualScreenshotCandidate[],
): ResolvedScreenshot | undefined {
  for (const candidate of candidates) {
    const absolutePath = join(worktreePath, candidate.relativePath);
    if (existsSync(absolutePath)) {
      return { ...candidate, absolutePath };
    }
  }
  return undefined;
}

export function resolveScreenshotCandidates(
  input: ScreenshotCandidateInput,
): VisualScreenshotCandidate[] {
  const { pageSpec, manifest, viewport } = input;
  const section = resolveTargetSection(pageSpec, input.pageId, input.sectionId);
  const onlyPage =
    pageSpec.content.pages.length === 1 ? pageSpec.content.pages[0] : undefined;
  const pageId = input.pageId ?? onlyPage?.id ?? "home";

  if (pageSpec.designReference.type === "image") {
    if (!section?.boundingBox) return [];
    return [
      {
        relativePath: cleanRelative(pageSpec.designReference.imagePath),
        source: "legacy-image",
        crop: section.boundingBox,
      },
    ];
  }

  const reference = pageSpec.designReference;
  const manifestSection = resolveManifestSection(manifest, pageId, input.sectionId);
  const screenshotsDir = cleanRoot(reference.screenshots);
  const candidates: VisualScreenshotCandidate[] = [];

  const manifestScreenshot = manifestSection?.screenshots?.[viewport.name];
  if (manifestScreenshot) {
    for (const relativePath of worktreePathsFor(reference.root, manifestScreenshot)) {
      candidates.push({
        relativePath,
        source: "manifest-section",
      });
    }
  }

  candidates.push({
    relativePath: posix.join(
      cleanRoot(reference.root),
      screenshotsDir,
      `${pageId}--${viewport.name}--${input.sectionId}.png`,
    ),
    source: "page-section",
  });

  const crop =
    manifestSection?.boundingBoxes?.[viewport.name] ?? section?.boundingBox;
  candidates.push({
    relativePath: posix.join(
      cleanRoot(reference.root),
      screenshotsDir,
      `${pageId}--${viewport.name}.png`,
    ),
    source: "page-full",
    ...(crop ? { crop } : {}),
  });

  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = `${candidate.relativePath}:${JSON.stringify(candidate.crop ?? null)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

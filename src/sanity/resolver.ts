import { indexPageCopy } from "../static-data";
import type { IndexPageCopy } from "../static-data/types";
import { loadSanityPreviewContent } from "./content";
import { applyPageOverrides } from "./overrides";
import type { PreviewPerspective } from "./preview/perspective";

export type SanityPreviewLoader = () => Promise<unknown>;

function warnFallback(message: string): void {
  console.warn(`[sanity] ${message}; using static copy.`);
}

export async function resolvePreviewSiteContent(
  loadDocument?: SanityPreviewLoader,
  perspective: PreviewPerspective = "drafts",
): Promise<IndexPageCopy> {
  let document: unknown;

  try {
    const loader = loadDocument ?? (() => loadSanityPreviewContent(undefined, perspective));
    document = await loader();
  } catch {
    warnFallback("Sanity preview request failed");
    return indexPageCopy;
  }

  if (!document) return indexPageCopy;

  return applyPageOverrides(indexPageCopy, document);
}

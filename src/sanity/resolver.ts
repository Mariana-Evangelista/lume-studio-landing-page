import { indexPageCopy } from "../static-data";
import type { IndexPageCopy } from "../static-data/types";
import { loadSanityPreviewContent } from "./content";
import { applySanityOverrides } from "./overrides";

export type SanityPreviewLoader = () => Promise<unknown>;

function warnFallback(message: string): void {
  console.warn(`[sanity] ${message}; using static copy.`);
}

export async function resolvePreviewSiteContent(
  loadDocument: SanityPreviewLoader = loadSanityPreviewContent,
): Promise<IndexPageCopy> {
  let document: unknown;

  try {
    document = await loadDocument();
  } catch {
    warnFallback("Sanity preview request failed");
    return indexPageCopy;
  }

  if (!document) {
    warnFallback("Sanity preview document unavailable");
    return indexPageCopy;
  }

  return applySanityOverrides(indexPageCopy, document);
}

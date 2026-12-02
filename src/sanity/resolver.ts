import { indexPageCopy } from "../static-data";
import type { IndexPageCopy } from "../static-data/types";
import { loadSanitySiteContent } from "./content";
import { applySanityOverrides } from "./overrides";

export type ResolveSiteContentOptions = {
  readonly preview: boolean;
};

export type SanityContentLoader = (preview: boolean) => Promise<unknown>;

function warnFallback(message: string): void {
  console.warn(`[sanity] ${message}; using static copy.`);
}

export async function resolveSiteContent(
  { preview }: ResolveSiteContentOptions,
  loadDocument: SanityContentLoader = loadSanitySiteContent,
): Promise<IndexPageCopy> {
  let document: unknown;

  try {
    document = await loadDocument(preview);
  } catch {
    warnFallback("Sanity content request failed");
    return indexPageCopy;
  }

  if (!document) {
    warnFallback("Sanity content unavailable");
    return indexPageCopy;
  }

  return applySanityOverrides(indexPageCopy, document);
}

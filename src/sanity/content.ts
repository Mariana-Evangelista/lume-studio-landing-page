import { getSanityReadClient } from "./client";
import { SANITY_DOCUMENT_TYPE } from "./config";

export const SANITY_SITE_CONTENT_QUERY = `*[_id == $documentId][0]`;

export type PreviewDocumentClient = {
  withConfig: (config: { perspective: "previewDrafts" }) => {
    fetch: (query: string, params: Record<string, string>) => Promise<unknown>;
  };
};

export async function loadSanityPreviewContent(
  client: PreviewDocumentClient | null = getSanityReadClient(),
): Promise<unknown> {
  if (!client) return null;

  return client
    .withConfig({ perspective: "previewDrafts" })
    .fetch(SANITY_SITE_CONTENT_QUERY, { documentId: SANITY_DOCUMENT_TYPE });
}

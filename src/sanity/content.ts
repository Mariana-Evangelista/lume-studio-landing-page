import { getSanityReadClient } from "./client";
import { SANITY_DOCUMENT_TYPE } from "./config";

const SANITY_SITE_CONTENT_QUERY = `*[_type == $documentType][0]`;

export async function loadSanitySiteContent(preview: boolean): Promise<unknown> {
  const client = getSanityReadClient();
  if (!client) return null;

  return client
    .withConfig({ perspective: preview ? "previewDrafts" : "published" })
    .fetch(SANITY_SITE_CONTENT_QUERY, { documentType: SANITY_DOCUMENT_TYPE });
}

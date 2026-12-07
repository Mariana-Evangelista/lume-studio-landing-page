import { getSanityReadClient } from "./client";
import { SANITY_SECTION_TYPE } from "./config";
import { readServerEnv } from "./server-env";
import { composeSectionContentDocument, type SectionContentDocument } from "./sections";

export const SANITY_SECTION_QUERY = `*[_type == $sectionType]{
  pageId,
  sectionId,
  content
}`;

export type PreviewDocumentClient = {
  withConfig: (config: {
    perspective: "drafts";
    stega?: { enabled: boolean; studioUrl: string };
  }) => {
    fetch: (query: string, params: Record<string, string>) => Promise<unknown>;
  };
};

export async function loadSanityPreviewContent(
  client: PreviewDocumentClient | null = getSanityReadClient(),
): Promise<unknown> {
  if (!client) return null;

  const studioUrl = readServerEnv("SANITY_STUDIO_URL") ?? "http://localhost:4321/admin";
  const documents = (await client
    .withConfig({
      perspective: "drafts",
      stega: { enabled: true, studioUrl },
    })
    .fetch(SANITY_SECTION_QUERY, { sectionType: SANITY_SECTION_TYPE })) as
    SectionContentDocument[] | null;

  return composeSectionContentDocument(documents ?? []);
}

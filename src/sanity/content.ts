import { getSanityReadClient } from "./client";
import { readServerEnv } from "./server-env";
import {
  composeSectionContentDocument,
  SECTION_TYPES,
  type SectionContentDocument,
} from "./sections";
import type { PreviewPerspective } from "./preview/perspective";

export const SANITY_SECTION_QUERY = `*[_type in $sectionTypes]`;

export type PreviewDocumentClient = {
  withConfig: (config: {
    perspective: PreviewPerspective;
    stega?: { enabled: boolean; studioUrl: string };
  }) => {
    fetch: (query: string, params: Record<string, string | string[]>) => Promise<unknown>;
  };
};

export async function loadSanityPreviewContent(
  client: PreviewDocumentClient | null = getSanityReadClient(),
  perspective: PreviewPerspective = "drafts",
): Promise<unknown> {
  if (!client) return null;

  const studioUrl = readServerEnv("SANITY_STUDIO_URL") ?? "http://localhost:4321/admin";
  const documents = (await client
    .withConfig({
      perspective,
      stega: { enabled: true, studioUrl },
    })
    .fetch(SANITY_SECTION_QUERY, { sectionTypes: SECTION_TYPES })) as
    SectionContentDocument[] | null;

  return composeSectionContentDocument(documents ?? []);
}

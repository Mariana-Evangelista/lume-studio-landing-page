export const SECTION_CONTENT_TYPE = "sectionContent";

export type SectionContentDocument = {
  readonly pageId: string;
  readonly sectionId: string;
  readonly content?: Record<string, unknown>;
};

export type ComposedPageSections = {
  pages: Record<string, { sections: Record<string, unknown> }>;
};

export function sectionDocumentId(pageId: string, sectionId: string): string {
  return `${pageId}.${sectionId}`;
}

export function composeSectionContentDocument(
  documents: readonly SectionContentDocument[],
): ComposedPageSections {
  const pages: ComposedPageSections["pages"] = {};

  for (const document of documents) {
    if (!document.pageId || !document.sectionId) continue;
    const page = pages[document.pageId] ?? { sections: {} };
    page.sections[document.sectionId] = document.content?.[document.sectionId] ?? {};
    pages[document.pageId] = page;
  }

  return { pages };
}

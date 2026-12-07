import { studioPages } from "./studio/section-manifest";

export type SectionContentDocument = {
  readonly _id: string;
  readonly _type: string;
  readonly [key: string]: unknown;
};

export type ComposedPageSections = {
  pages: Record<string, { sections: Record<string, unknown> }>;
};

const SECTION_FIELDS = new Set(["_id", "_type"]);

function isMetadataField(key: string): boolean {
  return SECTION_FIELDS.has(key) || key.startsWith("_");
}

function pascalCase(value: string): string {
  return value
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("");
}

export function sectionTypeName(pageId: string, sectionId: string): string {
  return `section${pascalCase(pageId)}${pascalCase(sectionId)}`;
}

export const SECTION_TYPES = studioPages.flatMap((page) =>
  page.sections.map((section) => sectionTypeName(page.id, section.id)),
);

export function parseSectionDocumentId(id: string): {
  pageId: string;
  sectionId: string;
} | null {
  const separator = id.indexOf(".");
  if (separator <= 0 || separator === id.length - 1) return null;
  return { pageId: id.slice(0, separator), sectionId: id.slice(separator + 1) };
}

export function sectionDocumentId(pageId: string, sectionId: string): string {
  return `${pageId}.${sectionId}`;
}

export function composeSectionContentDocument(
  documents: readonly SectionContentDocument[],
): ComposedPageSections {
  const pages: ComposedPageSections["pages"] = {};

  for (const document of documents) {
    const parsed = parseSectionDocumentId(document._id);
    if (!parsed) continue;

    const page = pages[parsed.pageId] ?? { sections: {} };
    page.sections[parsed.sectionId] = Object.fromEntries(
      Object.entries(document).filter(([key]) => !isMetadataField(key)),
    );
    pages[parsed.pageId] = page;
  }

  return { pages };
}

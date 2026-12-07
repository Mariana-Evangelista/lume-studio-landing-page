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
const DRAFT_ID_PREFIX = "drafts.";
const VERSION_ID_PREFIX = "versions.";

function isMetadataField(key: string): boolean {
  return SECTION_FIELDS.has(key) || key.startsWith("_");
}

export function publishedDocumentId(id: string): string {
  if (id.startsWith(DRAFT_ID_PREFIX)) {
    return id.slice(DRAFT_ID_PREFIX.length);
  }

  if (id.startsWith(VERSION_ID_PREFIX)) {
    const rest = id.slice(VERSION_ID_PREFIX.length);
    const separator = rest.indexOf(".");
    return separator === -1 ? id : rest.slice(separator + 1);
  }

  return id;
}

export function draftDocumentId(id: string): string {
  return `${DRAFT_ID_PREFIX}${publishedDocumentId(id)}`;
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
  const baseId = publishedDocumentId(id);
  const separator = baseId.indexOf(".");
  if (separator <= 0 || separator === baseId.length - 1) return null;
  return { pageId: baseId.slice(0, separator), sectionId: baseId.slice(separator + 1) };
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

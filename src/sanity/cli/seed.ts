import { createReadStream } from "node:fs";
import { basename, join } from "node:path";
import { mediaRegistry } from "../../images/registry";
import { SANITY_DOCUMENT_TYPE } from "../config";
import { parseSectionDocumentId, draftDocumentId } from "../sections";
import { sectionContentDocuments, type SectionSeedDocument } from "../studio/seed-value";
import { writeClient } from "./client";
import { loadSanityEnv } from "./env";
import { readImageRef } from "./media-url";

type Document = Record<string, unknown>;
type SectionDocument = SectionSeedDocument & Document;

function readMediaSlot(document: Document, field: string): Record<string, unknown> {
  const value = document[field];
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function setMediaSlot(
  document: Document,
  field: string,
  value: { image: { _type: "image"; asset: { _type: "reference"; _ref: string } }; alt: string },
): void {
  document[field] = value;
}

export function buildSectionSeedDocuments(
  existingDocuments: readonly SectionDocument[],
): SectionDocument[] {
  const existingById = new Map(existingDocuments.map((document) => [document._id, document]));

  return sectionContentDocuments().map((document) => {
    const existing = existingById.get(document._id);
    const next = document as SectionDocument;
    const parsed = parseSectionDocumentId(document._id);
    if (!parsed) return next;

    for (const slot of mediaRegistry) {
      if (slot.pageId !== parsed.pageId || slot.sectionId !== parsed.sectionId) continue;
      const media = existing ? readImageRef(existing, slot.fieldName) : undefined;
      if (!media) continue;
      setMediaSlot(next, slot.fieldName, {
        image: { _type: "image", asset: { _type: "reference", _ref: media.ref } },
        alt: media.alt.length > 0 ? media.alt : slot.alt,
      });
    }

    return next;
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  loadSanityEnv();
  if (args.includes("--production")) process.env.SANITY_DATASET = "production";

  const client = writeClient();
  const reset = args.includes("--reset");
  const seedDocuments = sectionContentDocuments();
  const ids = seedDocuments.map((document) => document._id);
  const existing = reset
    ? []
    : ((await client.fetch(`*[_id in $ids]{...}`, { ids })) as SectionDocument[]);
  const existingById = new Map(existing.map((document) => [document._id, document]));
  const documents = buildSectionSeedDocuments(existing);

  let uploaded = 0;
  for (const document of documents) {
    const parsed = parseSectionDocumentId(document._id);
    if (!parsed) continue;

    for (const slot of mediaRegistry) {
      if (slot.pageId !== parsed.pageId || slot.sectionId !== parsed.sectionId) continue;
      if (readImageRef(document, slot.fieldName)) continue;

      const absolute = join(process.cwd(), slot.sourcePath);
      const asset = await client.assets.upload("image", createReadStream(absolute), {
        filename: basename(absolute),
      });
      const existingDocument = existingById.get(document._id);
      const existingAlt = existingDocument
        ? readMediaSlot(existingDocument, slot.fieldName).alt
        : undefined;
      const alt =
        typeof existingAlt === "string" && existingAlt.length > 0 ? existingAlt : slot.alt;
      setMediaSlot(document, slot.fieldName, {
        image: { _type: "image", asset: { _type: "reference", _ref: asset._id } },
        alt,
      });
      uploaded += 1;
    }
  }

  const expectedTypes = new Map(documents.map((document) => [document._id, document._type]));
  const tracked = (await client.fetch(
    `*[_type match "section*" || _type == "sectionContent" || _id == "siteContent"]{_id, _type}`,
  )) as Array<{ _id: string; _type: string }>;
  const deleteIds = new Set<string>();
  for (const document of tracked) {
    const expected = expectedTypes.get(document._id);
    if (
      document._id === SANITY_DOCUMENT_TYPE ||
      !expected ||
      expected !== document._type ||
      reset
    ) {
      deleteIds.add(document._id);
    }
  }

  if (deleteIds.size > 0) {
    const cleanup = client.transaction();
    for (const id of deleteIds) {
      cleanup.delete(id);
      cleanup.delete(draftDocumentId(id));
    }
    await cleanup.commit();
  }

  const transaction = client.transaction();
  for (const document of documents) {
    transaction.createOrReplace(document);
    transaction.delete(draftDocumentId(document._id));
  }
  await transaction.commit();

  console.warn(
    uploaded > 0
      ? `Sanity baseline seeded with ${uploaded} image(s) across ${documents.length} section document(s).`
      : `Sanity baseline already has its media; ${documents.length} section document(s) are up to date.`,
  );
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

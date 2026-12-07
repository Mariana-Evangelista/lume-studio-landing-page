import { createReadStream } from "node:fs";
import { basename, join } from "node:path";
import { mediaRegistry } from "../../images/registry";
import { SANITY_DOCUMENT_TYPE, SANITY_SECTION_TYPE } from "../config";
import { sectionContentDocuments, type SiteContentDocument } from "../studio/seed-value";
import { writeClient } from "./client";
import { loadSanityEnv } from "./env";
import { readImageRef } from "./media-url";

type SectionDocument = SiteContentDocument & {
  pageId: string;
  sectionId: string;
  content?: Record<string, unknown>;
};

function readMediaSlot(document: Record<string, unknown>, field: string): Record<string, unknown> {
  const value = field.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[key];
  }, document);
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function setMediaSlot(
  document: Record<string, unknown>,
  field: string,
  value: { image: { _type: "image"; asset: { _type: "reference"; _ref: string } }; alt: string },
): void {
  const keys = field.split(".");
  const name = keys.pop();
  if (!name) throw new Error(`Invalid media field "${field}".`);

  let target: Record<string, unknown> = document;
  for (const key of keys) {
    const current = target[key];
    target[key] = current && typeof current === "object" ? current : {};
    target = target[key] as Record<string, unknown>;
  }
  target[name] = value;
}

function mediaPath(sectionId: string, fieldName: string): string {
  return `content.${sectionId}.${fieldName}`;
}

export function buildSectionSeedDocuments(
  existingDocuments: readonly SectionDocument[],
): SectionDocument[] {
  const existingById = new Map(existingDocuments.map((document) => [document._id, document]));

  return sectionContentDocuments().map((document) => {
    const existing = existingById.get(document._id);
    const next: SectionDocument = document as SectionDocument;

    for (const slot of mediaRegistry) {
      if (slot.pageId !== next.pageId || slot.sectionId !== next.sectionId) continue;
      const path = mediaPath(next.sectionId, slot.fieldName);
      const media = existing ? readImageRef(existing, path) : undefined;
      if (!media) continue;
      setMediaSlot(next, path, {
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
  const existing = reset
    ? []
    : ((await client.fetch(
        `*[_type == "${SANITY_SECTION_TYPE}"]{_id, pageId, sectionId, content}`,
      )) as SectionDocument[]);
  const existingById = new Map(existing.map((document) => [document._id, document]));
  const documents = buildSectionSeedDocuments(existing);

  let uploaded = 0;
  for (const document of documents) {
    for (const slot of mediaRegistry) {
      if (slot.pageId !== document.pageId || slot.sectionId !== document.sectionId) continue;
      const path = mediaPath(document.sectionId, slot.fieldName);
      if (readImageRef(document, path)) continue;

      const absolute = join(process.cwd(), slot.sourcePath);
      const asset = await client.assets.upload("image", createReadStream(absolute), {
        filename: basename(absolute),
      });
      const existingDocument = existingById.get(document._id);
      const existingAlt = existingDocument ? readMediaSlot(existingDocument, path).alt : undefined;
      const alt =
        typeof existingAlt === "string" && existingAlt.length > 0 ? existingAlt : slot.alt;
      setMediaSlot(document, path, {
        image: { _type: "image", asset: { _type: "reference", _ref: asset._id } },
        alt,
      });
      uploaded += 1;
    }
  }

  const currentIds = new Set(documents.map((document) => document._id));
  const staleIds = existing.map((document) => document._id).filter((id) => !currentIds.has(id));

  const transaction = client.transaction();
  for (const document of documents) transaction.createOrReplace(document);
  for (const id of staleIds) transaction.delete(id);
  transaction.delete(SANITY_DOCUMENT_TYPE);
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

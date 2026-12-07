import type { SanityClient } from "@sanity/client";
import { mediaRegistry } from "../../images/registry";
import { SANITY_SECTION_TYPE } from "../config";
import { composeSectionContentDocument, type SectionContentDocument } from "../sections";
import { readImageRef } from "./media-url";

type Document = Record<string, unknown>;

type Asset = {
  readonly _id: string;
  readonly _createdAt?: string;
};

function collectRefs(document: Document): Set<string> {
  const refs = new Set<string>();
  for (const slot of mediaRegistry) {
    const media = readImageRef(document, slot.field);
    if (media) refs.add(media.ref);
  }
  return refs;
}

export async function listOrphanAssets(
  client: Pick<SanityClient, "fetch" | "withConfig">,
): Promise<readonly Asset[]> {
  const query = `*[_type == "${SANITY_SECTION_TYPE}"]{pageId, sectionId, content}`;
  const published = (await client.fetch(query)) as SectionContentDocument[];
  const draftClient = client.withConfig({ perspective: "raw" });
  const draft = (await draftClient.fetch(
    `*[_id in path("drafts.**") && _type == "${SANITY_SECTION_TYPE}"]{pageId, sectionId, content}`,
  )) as SectionContentDocument[];
  const refs = new Set([
    ...collectRefs(composeSectionContentDocument(published) as Document),
    ...collectRefs(composeSectionContentDocument(draft) as Document),
  ]);
  const assets = (await client.fetch(
    `*[_type == "sanity.imageAsset"]{_id, _createdAt}`,
  )) as Asset[];
  return assets.filter((asset) => !refs.has(asset._id));
}

export async function pruneOrphanAssets(
  client: Pick<SanityClient, "delete">,
  assets: readonly Asset[],
  graceDays = 7,
): Promise<readonly string[]> {
  const cutoff = Date.now() - graceDays * 24 * 60 * 60 * 1000;
  const removed: string[] = [];
  for (const asset of assets) {
    const createdAt = asset._createdAt ? Date.parse(asset._createdAt) : Number.NaN;
    if (Number.isNaN(createdAt) || createdAt > cutoff) continue;
    await client.delete(asset._id);
    removed.push(asset._id);
  }
  return removed;
}

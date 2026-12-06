import type { SanityClient } from "@sanity/client";
import { mediaRegistry } from "../../images/registry";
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
  client: Pick<SanityClient, "fetch">,
): Promise<readonly Asset[]> {
  const published = (await client.fetch(`*[_id == "siteContent"][0]`)) as Document | null;
  const draft = (await client.fetch(`*[_id == "drafts.siteContent"][0]`)) as Document | null;
  const refs = new Set([...collectRefs(published ?? {}), ...collectRefs(draft ?? {})]);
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

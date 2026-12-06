import type { SanityClient } from "@sanity/client";
import { mediaRegistry } from "../../images/registry";

type Document = Record<string, unknown>;

type Asset = {
  readonly _id: string;
  readonly _createdAt?: string;
};

function collectRefs(document: Document): Set<string> {
  const refs = new Set<string>();
  for (const slot of mediaRegistry) {
    const [section, name] = slot.field.split(".");
    const value = document[section];
    if (!value || typeof value !== "object") continue;
    const media = (value as Record<string, unknown>)[name];
    if (!media || typeof media !== "object") continue;
    const ref = (media as { image?: { asset?: { _ref?: unknown } } }).image?.asset?._ref;
    if (typeof ref === "string") refs.add(ref);
  }
  return refs;
}

export async function listOrphanAssets(
  client: Pick<SanityClient, "fetch">,
): Promise<readonly Asset[]> {
  const document = (await client.fetch(`*[_id == "siteContent"][0]`)) as Document | null;
  const refs = collectRefs(document ?? {});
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

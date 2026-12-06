import { mediaRegistry } from "../../images/registry";
import { getSanityReadClient } from "../client";
import { loadSanityPreviewContent } from "../content";
import { parseImageRef, readImageRef } from "../cli/media-url";

export type PreviewMediaEntry = {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
};

export type PreviewMedia = Record<string, PreviewMediaEntry>;

export async function resolvePreviewMedia(): Promise<PreviewMedia> {
  let document: unknown;
  try {
    document = await loadSanityPreviewContent(getSanityReadClient());
  } catch {
    return {};
  }

  if (!document || typeof document !== "object") return {};

  const projectId = process.env.PUBLIC_SANITY_PROJECT_ID ?? process.env.SANITY_PROJECT_ID ?? "";
  const dataset = process.env.PUBLIC_SANITY_DATASET ?? process.env.SANITY_DATASET ?? "";
  if (!projectId || !dataset) return {};

  const media: PreviewMedia = {};
  for (const slot of mediaRegistry) {
    const image = readImageRef(document as Record<string, unknown>, slot.field);
    if (!image) continue;
    const alt = slot.decorative === true ? "" : image.alt;
    if (slot.decorative !== true && alt.trim().length === 0) continue;
    const { width, height } = parseImageRef(image.ref);
    media[slot.id] = {
      src: `/preview/media/${encodeURIComponent(slot.id)}`,
      alt,
      width,
      height,
    };
  }
  return media;
}

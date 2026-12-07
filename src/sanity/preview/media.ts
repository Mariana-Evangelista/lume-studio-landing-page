import { VERCEL_STEGA_REGEX } from "@vercel/stega";
import { isValidAlt, mediaRegistry } from "../../images/registry";
import { getSanityReadClient } from "../client";
import { loadSanityPreviewContent } from "../content";
import { parseImageRef, readImageRef } from "../cli/media-url";
import { previewMediaSrc } from "./media-src";
import type { PreviewPerspective } from "./perspective";

export type PreviewMediaEntry = {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
};

export type PreviewMedia = Record<string, PreviewMediaEntry>;

export async function resolvePreviewMedia(
  perspective: PreviewPerspective = "drafts",
): Promise<PreviewMedia> {
  let document: unknown;
  try {
    document = await loadSanityPreviewContent(getSanityReadClient(), perspective);
  } catch {
    return {};
  }

  if (!document || typeof document !== "object") return {};

  const media: PreviewMedia = {};
  for (const slot of mediaRegistry) {
    const image = readImageRef(document as Record<string, unknown>, slot.field);
    if (!image) continue;
    const alt = slot.decorative === true ? "" : image.alt;
    const visibleAlt = alt.replace(VERCEL_STEGA_REGEX, "");
    if (!isValidAlt(slot, visibleAlt)) continue;
    try {
      const { width, height } = parseImageRef(image.ref);
      media[slot.id] = {
        src: previewMediaSrc(slot.id, image.ref),
        alt: visibleAlt,
        width,
        height,
      };
    } catch {
      continue;
    }
  }
  return media;
}

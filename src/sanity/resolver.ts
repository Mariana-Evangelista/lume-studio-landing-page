import { z } from "zod";

import type {
  ResolveSanityOverlayOptions,
  SanityOverlay,
  SectionId,
} from "../types/global";
import {
  getAllowlistedImageSlot,
  getAllowlistedTextKind,
  SANITY_ALLOWLIST,
  toOverlayKey,
} from "./allowlist";
import { buildSupportingImageUrl, fetchSiteContentDocument } from "./client";

const MAX_TEXT_LENGTH = 5_000;
const MAX_LIST_LENGTH = 50;

const textValue = z.string().trim().min(1).max(MAX_TEXT_LENGTH);

/** Array-path overrides keep element count and order aligned with the PageSpec. */
const textListOverride = z.array(textValue.nullable()).max(MAX_LIST_LENGTH);

const imageAssetRef = z
  .string()
  .regex(/^image-[A-Za-z0-9]+-\d+x\d+-[A-Za-z0-9]+$/);

const imageSource = z.object({
  _type: z.literal("image").optional(),
  asset: z.object({ _ref: imageAssetRef }),
});

const imageEntry = z.object({
  slot: z.string().nullish(),
  alt: z.string().nullish(),
  image: z.unknown(),
});

type ImageEntry = z.infer<typeof imageEntry>;

const siteContentResponse = z.object({
  text: z.record(z.string(), z.unknown()).nullish(),
  images: z.array(imageEntry).max(MAX_LIST_LENGTH).nullish(),
});

export const EMPTY_SANITY_OVERLAY: SanityOverlay = {
  text: {},
  images: {},
};

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const warn = (message: string): void => {
  console.warn(`[sanity] ${message}`);
};

const isSectionId = (value: string): value is SectionId =>
  Object.hasOwn(SANITY_ALLOWLIST, value);

interface MutableRecord {
  [key: string]: unknown;
}

const isMutableRecord = (value: unknown): value is MutableRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Assigns one override onto a cloned copy object.
 *
 * A `[]` segment addresses an existing array element by position, so a shorter
 * or longer Sanity list can never change how many items the page renders.
 */
const mergeTextValue = (
  target: unknown,
  segments: readonly string[],
  value: unknown,
): void => {
  const [segment, ...rest] = segments;
  if (segment === undefined) return;

  const isCollection = segment.endsWith("[]");
  const key = isCollection ? segment.slice(0, -2) : segment;

  if (!isMutableRecord(target) || !Object.hasOwn(target, key)) return;

  if (isCollection) {
    const collection = target[key];
    if (!Array.isArray(collection) || !Array.isArray(value)) return;

    const length = Math.min(collection.length, value.length);
    for (let index = 0; index < length; index += 1) {
      const entry: unknown = value[index];
      if (typeof entry !== "string") continue;
      if (rest.length === 0) {
        collection[index] = entry;
        continue;
      }
      mergeTextValue(collection[index], rest, entry);
    }
    return;
  }

  if (rest.length === 0) {
    if (typeof value === "string") target[key] = value;
    return;
  }

  mergeTextValue(target[key], rest, value);
};

const readTextEntry = (
  overlayText: MutableRecord,
  key: string,
  rawValue: unknown,
): void => {
  const separator = key.indexOf(".");
  if (separator <= 0) return;

  const sectionId = key.slice(0, separator);
  const path = key.slice(separator + 1);

  if (!isSectionId(sectionId)) return;

  const kind = getAllowlistedTextKind(sectionId, path);
  if (!kind) return;

  const parsed =
    kind === "list"
      ? textListOverride.safeParse(rawValue)
      : textValue.safeParse(rawValue);
  if (!parsed.success) return;

  overlayText[toOverlayKey(sectionId, path)] = parsed.data;
};

const readImageEntry = (
  overlayImages: Record<string, SanityOverlay["images"][string]>,
  entry: ImageEntry,
): void => {
  if (typeof entry.slot !== "string") return;

  const slot = getAllowlistedImageSlot(entry.slot);
  if (!slot) return;

  const alt = textValue.safeParse(entry.alt);
  if (!alt.success) return;

  if (!imageSource.safeParse(entry.image).success) return;

  const url = buildSupportingImageUrl(entry.image);
  if (!url) return;

  overlayImages[slot.id] = { url, alt: alt.data };
};

/**
 * Validates an arbitrary Sanity response into a safe override set.
 *
 * Nothing here can add structure: a value is only kept when the allowlist
 * declares the field, strings must be non-empty, array overrides are matched to
 * existing PageSpec elements index for index, and every failure is dropped so
 * the PageSpec default survives. Unknown or unauthorized fields are ignored.
 */
export const sanitizeSiteContent = (document: unknown): SanityOverlay => {
  const parsed = siteContentResponse.safeParse(document);
  if (!parsed.success) {
    warn("content document did not match the expected shape; using PageSpec defaults");
    return EMPTY_SANITY_OVERLAY;
  }

  const text: MutableRecord = {};
  for (const [key, rawValue] of Object.entries(parsed.data.text ?? {})) {
    readTextEntry(text, key, rawValue);
  }

  const images: Record<string, SanityOverlay["images"][string]> = {};
  for (const entry of parsed.data.images ?? []) {
    readImageEntry(images, entry);
  }

  return { text: text as SanityOverlay["text"], images };
};

/**
 * Loads the overlay for the current build/request.
 *
 * Missing credentials, a network failure and a malformed document all resolve
 * to the empty overlay, which is exactly the PageSpec default.
 */
export const resolveSanityOverlay = async ({
  fetchDocument = fetchSiteContentDocument,
}: ResolveSanityOverlayOptions = {}): Promise<SanityOverlay> => {
  try {
    const document = await fetchDocument();
    if (document === null || document === undefined) {
      return EMPTY_SANITY_OVERLAY;
    }
    return sanitizeSiteContent(document);
  } catch (error) {
    warn(
      `content fetch failed, rendering PageSpec defaults (${describeError(error)})`,
    );
    return EMPTY_SANITY_OVERLAY;
  }
};

/**
 * Merges allowlisted text overrides onto already-resolved section copy.
 *
 * The copy is cloned first, so PageSpec values are never mutated, and only
 * paths that exist in both the allowlist and the copy are touched.
 */
export const applySanityOverlay = <Copy extends object>(
  sectionId: SectionId,
  copy: Copy,
  overlay: SanityOverlay,
): Copy => {
  const paths = SANITY_ALLOWLIST[sectionId].text.filter((path) =>
    Object.hasOwn(overlay.text, toOverlayKey(sectionId, path)),
  );

  if (paths.length === 0) return copy;

  const draft: unknown = structuredClone(copy);

  for (const path of paths) {
    mergeTextValue(draft, path.split("."), overlay.text[toOverlayKey(sectionId, path)]);
  }

  return draft as Copy;
};

import type { SectionId } from "../types/global";
import {
  SANITY_ALLOWLIST,
  SANITY_SECTION_IDS,
  toOverlayKey,
} from "./allowlist";

/**
 * The single content document the site reads from Sanity.
 *
 * Shape (see `SANITY_ALLOWLIST` for what may appear inside `copy`):
 *
 * {
 *   _id: "siteCopy",
 *   _type: "siteCopy",
 *   sections: [
 *     { _key: "hero", id: "hero", copy: { mainText: "...", actions: { primaryCta: "..." } } },
 *     {
 *       _key: "about-classes",
 *       id: "about-classes",
 *       copy: { classCards: [{ title: "...", description: "..." }] },
 *     },
 *   ],
 *   supportingImages: [
 *     { slot: "about-classes.classCards.0.image", alt: "...", image: { _type: "image", asset: { _ref } } },
 *   ],
 * }
 */
export const SITE_CONTENT_DOCUMENT_ID = "siteCopy";
export const SITE_CONTENT_DOCUMENT_TYPE = "siteCopy";

/** The document id is fixed so a single fetch addresses all editable copy. */
const sectionTextProjection = (sectionId: SectionId, path: string): string =>
  `    "${toOverlayKey(sectionId, path)}": sections[id == "${sectionId}"][0].copy.${path}`;

const TEXT_PROJECTION = SANITY_SECTION_IDS.flatMap((sectionId) =>
  SANITY_ALLOWLIST[sectionId].text.map((path) =>
    sectionTextProjection(sectionId, path),
  ),
).join(",\n");

/**
 * One query for allowlisted section copy and supporting images.
 *
 * The projection is generated from the allowlist, so the request itself can
 * only return editable fields; the resolver still re-checks every value.
 */
export const SITE_CONTENT_QUERY = `*[_type == "${SITE_CONTENT_DOCUMENT_TYPE}" && _id == "${SITE_CONTENT_DOCUMENT_ID}"][0]{
  "text": {
${TEXT_PROJECTION}
  },
  "images": supportingImages[]{
    "slot": slot,
    "alt": alt,
    "image": image
  }
}`;

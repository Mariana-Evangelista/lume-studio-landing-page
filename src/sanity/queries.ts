import type { SectionId } from "../types/global";
import {
  SANITY_ALLOWLIST,
  SANITY_SECTION_IDS,
  toOverlayKey,
} from "./allowlist";
import { SECTION_FIELD_NAMES } from "./section-fields";

/**
 * The single content document the site reads from Sanity.
 *
 * Each section is a fixed field on the document (section ids with hyphens are
 * camelCased because Sanity field names cannot contain them), and only the
 * allowlisted paths exist inside it:
 *
 * {
 *   _id: "siteCopy",
 *   _type: "siteCopy",
 *   hero: { mainText: "...", actions: { primaryCta: "..." } },
 *   aboutClasses: { classCards: [{ title: "...", description: "..." }] },
 *   supportingImages: [
 *     { slot: "about-classes.classCards.0.image", alt: "...", image: { _type: "image", asset: { _ref } } },
 *   ],
 * }
 */
export const SITE_CONTENT_DOCUMENT_ID = "siteCopy";
export const SITE_CONTENT_DOCUMENT_TYPE = "siteCopy";

/** The document id is fixed so a single fetch addresses all editable copy. */
const sectionTextProjection = (sectionId: SectionId, path: string): string =>
  `    "${toOverlayKey(sectionId, path)}": ${SECTION_FIELD_NAMES[sectionId]}.${path}`;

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

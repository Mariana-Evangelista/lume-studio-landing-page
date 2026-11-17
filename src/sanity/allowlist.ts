import type {
  SanityImageSlot,
  SanitySectionAllowlist,
  SanityTextKind,
  SectionId,
} from "../types/global";

/**
 * The only fields Sanity may override.
 *
 * Every path below points at visible copy inside a section's `copy` object in
 * `page-spec.json`. A trailing `[]` addresses every element of an array, and
 * elements are overridden index for index, so Sanity can never add, remove or
 * reorder anything.
 *
 * Deliberately absent, and therefore PageSpec-owned: hrefs and link
 * destinations, routes, SEO metadata, section order and visibility, layout and
 * responsive settings, design tokens, the booking URL, the logo, the map, the
 * hero video and hero poster, and section-level technical configuration.
 *
 * `imageAlt` belongs to the shipped local asset and is not editable on its own.
 * Supporting photography is editable only through an explicit
 * `SANITY_IMAGE_SLOTS` entry, which carries its own required alt text.
 */
export const SANITY_ALLOWLIST: Readonly<Record<SectionId, SanitySectionAllowlist>> = {
  header: {
    text: [
      "brand",
      "desktopNavigation.home",
      "desktopNavigation.aboutUs.label",
      "desktopNavigation.aboutUs.items[]",
      "desktopNavigation.pricing",
      "desktopNavigation.faq",
      "cta",
      "mobileMenu.items[]",
      "mobileMenu.cta",
    ],
    images: [],
  },
  hero: {
    // The hero video and its poster are static project assets, never Sanity fields.
    text: [
      "eyebrow",
      "mainText",
      "supportingText",
      "actions.primaryCta",
      "actions.secondaryCta",
    ],
    images: [],
  },
  "about-introduction": {
    // The studio photograph is the PageSpec asset A04, so its alt stays with it.
    text: ["eyebrow", "heading", "subheading", "lead", "body[]"],
    images: [],
  },
  "about-classes": {
    // Card numbers encode sequence, which is structure; only their text is editable.
    text: [
      "eyebrow",
      "heading",
      "intro",
      "classCards[].title",
      "classCards[].description",
      "classCards[].cta",
    ],
    images: [
      {
        id: "about-classes.classCards.0.image",
        sectionId: "about-classes",
        altPath: "classCards.0.imageAlt",
        pageSpecAssetId: "A05",
        description: "Small Group Pilates card photograph.",
      },
      {
        id: "about-classes.classCards.1.image",
        sectionId: "about-classes",
        altPath: "classCards.1.imageAlt",
        pageSpecAssetId: "A06",
        description: "Private Pilates card photograph.",
      },
      {
        id: "about-classes.classCards.2.image",
        sectionId: "about-classes",
        altPath: "classCards.2.imageAlt",
        pageSpecAssetId: "A07",
        description: "Introductory Trial card photograph.",
      },
    ],
  },
  "about-first-visit": {
    text: ["eyebrow", "heading", "intro", "steps[].title", "steps[].description"],
    images: [],
  },
  "about-instructors": {
    text: [
      "eyebrow",
      "heading",
      "intro",
      "instructors[].name",
      "instructors[].role",
      "instructors[].bio",
    ],
    images: [
      {
        id: "about-instructors.instructors.0.image",
        sectionId: "about-instructors",
        altPath: "instructors.0.imageAlt",
        pageSpecAssetId: "A08",
        description: "Portrait for the founder profile.",
      },
      {
        id: "about-instructors.instructors.1.image",
        sectionId: "about-instructors",
        altPath: "instructors.1.imageAlt",
        pageSpecAssetId: "A09",
        description: "Portrait for the senior instructor profile.",
      },
    ],
  },
  "about-testimonials": {
    text: [
      "eyebrow",
      "heading",
      "intro",
      "conceptNote",
      "quotes[].text",
      "quotes[].attribution",
    ],
    images: [],
  },
  pricing: {
    // Price display text is editable; package terms and the booking destination are not.
    text: [
      "eyebrow",
      "heading",
      "intro",
      "plans[].badge",
      "plans[].label",
      "plans[].title",
      "plans[].price",
      "plans[].period",
      "plans[].description",
      "plans[].option",
      "plans[].cta",
      "disclaimer",
    ],
    images: [],
  },
  faq: {
    text: [
      "eyebrow",
      "heading",
      "intro",
      "items[].question",
      "items[].answer",
    ],
    images: [],
  },
  "visit-details": {
    // Address, hours and contact details are display text only; their hrefs are PageSpec-owned.
    text: [
      "eyebrow",
      "heading",
      "intro",
      "hours.label",
      "hours.mondayToFriday",
      "hours.saturday",
      "hours.sunday",
      "studio.label",
      "studio.address",
      "studio.note",
      "email.label",
      "email.value",
      "instagram.label",
      "instagram.value",
      "map.alt",
      "map.studioLabel",
      "map.streetLabel",
      "map.placeholderLabel",
    ],
    images: [],
  },
  footer: {
    text: [
      "brand",
      "promise",
      "studioLinks.heading",
      "studioLinks.items[]",
      "aboutLinks.heading",
      "aboutLinks.items[]",
      "contact.heading",
      "contact.socialLinks[]",
      "contact.email",
      "contact.instagram",
      "contact.cta",
      "copyright",
      "legalLinks[]",
    ],
    images: [],
  },
};

/** Every section that accepts overrides, in PageSpec order. */
export const SANITY_SECTION_IDS = Object.keys(
  SANITY_ALLOWLIST,
) as readonly SectionId[];

/**
 * Overlay keys drop the `[]` traversal marker, so an override for
 * `classCards[].title` is addressed as `<section>.classCards.title`.
 * The marker only exists to tell the query generator to map the array.
 */
export const toOverlayPath = (path: string): string =>
  path.replaceAll("[]", "");

/** Full override key for one allowlisted section path. */
export const toOverlayKey = (sectionId: SectionId, path: string): string =>
  `${sectionId}.${toOverlayPath(path)}`;

/** Supporting-image slots, flattened for the resolver's slot lookup. */
export const SANITY_IMAGE_SLOTS: readonly SanityImageSlot[] =
  SANITY_SECTION_IDS.flatMap((sectionId) => SANITY_ALLOWLIST[sectionId].images);

const ALLOWLISTED_TEXT_KINDS = new Map<
  string,
  ReadonlyMap<string, SanityTextKind>
>(
  SANITY_SECTION_IDS.map((sectionId) => [
    sectionId,
    new Map(
      SANITY_ALLOWLIST[sectionId].text.map(
        (path) =>
          [
            toOverlayPath(path),
            path.endsWith("[]") ? "list" : "text",
          ] as const,
      ),
    ),
  ]),
);

const IMAGE_SLOTS_BY_ID = new Map<string, SanityImageSlot>(
  SANITY_IMAGE_SLOTS.map((slot) => [slot.id, slot]),
);

/**
 * Declared shape for one visible-text path, or undefined when the allowlist
 * does not include it. The shape comes from the declaration, never from the
 * incoming payload, so a list can never override a single string.
 */
export const getAllowlistedTextKind = (
  sectionId: SectionId,
  path: string,
): SanityTextKind | undefined =>
  ALLOWLISTED_TEXT_KINDS.get(sectionId)?.get(toOverlayPath(path));

/** Returns the declared supporting-image slot, or undefined for anything else. */
export const getAllowlistedImageSlot = (
  slotId: string,
): SanityImageSlot | undefined => IMAGE_SLOTS_BY_ID.get(slotId);

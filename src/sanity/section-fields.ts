import type { SectionId } from "../types/global";

/**
 * Sanity field names cannot contain hyphens, so each PageSpec section id is
 * mapped to a camelCase document field. Both the Studio schema and the GROQ
 * projection read this map, which keeps the document shape and the allowlist
 * pointing at the same place.
 */
export const SECTION_FIELD_NAMES: Readonly<Record<SectionId, string>> = {
  header: "header",
  hero: "hero",
  "about-introduction": "aboutIntroduction",
  "about-classes": "aboutClasses",
  "about-first-visit": "aboutFirstVisit",
  "about-instructors": "aboutInstructors",
  "about-testimonials": "aboutTestimonials",
  pricing: "pricing",
  faq: "faq",
  "visit-details": "visitDetails",
  footer: "footer",
};

/** Human-readable Studio titles for the generated section groups. */
export const SECTION_TITLES: Readonly<Record<SectionId, string>> = {
  header: "Header",
  hero: "Hero",
  "about-introduction": "About: introduction",
  "about-classes": "About: classes",
  "about-first-visit": "About: first visit",
  "about-instructors": "About: instructors",
  "about-testimonials": "About: testimonials",
  pricing: "Pricing",
  faq: "FAQ",
  "visit-details": "Visit details",
  footer: "Footer",
};

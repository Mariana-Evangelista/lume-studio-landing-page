import { siteContent } from "./site-content";
import type { IndexPageCopy, NotFoundCopy } from "./types";

const indexSections = siteContent.pages.index.sections;

export const indexPageCopy: IndexPageCopy = {
  header: indexSections.header,
  hero: indexSections.hero,
  aboutIntroduction: indexSections["about-introduction"],
  aboutClasses: indexSections["about-classes"],
  aboutFirstVisit: indexSections["about-first-visit"],
  aboutInstructors: indexSections["about-instructors"],
  aboutTestimonials: indexSections["about-testimonials"],
  pricing: indexSections.pricing,
  faq: indexSections.faq,
  visitDetails: indexSections["visit-details"],
  footer: indexSections.footer,
};

export const notFoundCopy: NotFoundCopy = siteContent.notFound;

export const shellCopy = {
  skipToContent: "Skip to content",
  externalLinkHint: "opens in a new tab",
} as const;

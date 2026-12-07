import { indexPageCopy } from "../../static-data";
import type {
  CopyFaqEntry,
  CopyItem,
  CopyLink,
  CopyTestimonial,
  IndexPageCopy,
} from "../../static-data/types";
import { getMediaSlot } from "../../images/registry";
import { SANITY_SECTION_TYPE } from "../config";
import { sectionDocumentId } from "../sections";

export type SiteContentValue = Record<string, unknown>;

export type SiteContentDocument = SiteContentValue & { _id: string; _type: string };

export type SectionContentDocument = SiteContentValue & {
  _id: string;
  _type: string;
  pageId: string;
  sectionId: string;
  content: Record<string, SiteContentValue>;
};

function media(slotId: string): SiteContentValue {
  return { alt: getMediaSlot(slotId)?.alt ?? "" };
}

function titles(items: readonly CopyItem[]): SiteContentValue[] {
  return items.map((item, index) => ({ _key: `item-${index}`, title: item.title }));
}

function details(items: readonly CopyItem[]): SiteContentValue[] {
  return items.map((item, index) => ({
    _key: `detail-${index}`,
    title: item.title,
    body: item.body ?? "",
  }));
}

function labels(links: readonly CopyLink[]): SiteContentValue[] {
  return links.map((link, index) => ({ _key: `link-${index}`, label: link.label }));
}

function label(link: CopyLink): SiteContentValue {
  return { label: link.label };
}

function testimonials(items: readonly CopyTestimonial[]): SiteContentValue[] {
  return items.map((item, index) => ({
    _key: `testimonial-${index}`,
    quote: item.quote,
    name: item.name,
  }));
}

function faqEntries(items: readonly CopyFaqEntry[]): SiteContentValue[] {
  return items.map((item, index) => ({
    _key: `faq-${index}`,
    question: item.question,
    answer: item.answer,
  }));
}

function pageSections(copy: IndexPageCopy = indexPageCopy): Record<string, SiteContentValue> {
  return {
    header: {
      items: titles(copy.header.items),
      links: labels(copy.header.links),
      cta: label(copy.header.cta),
    },
    hero: {
      eyebrow: copy.hero.eyebrow,
      headline: copy.hero.headline,
      supportLine: copy.hero.supportLine,
      links: labels(copy.hero.links),
      cta: label(copy.hero.cta),
    },
    aboutIntroduction: {
      eyebrow: copy.aboutIntroduction.eyebrow,
      headline: copy.aboutIntroduction.headline,
      body: copy.aboutIntroduction.body,
      studio: media("aboutIntroduction.studio"),
    },
    aboutClasses: {
      eyebrow: copy.aboutClasses.eyebrow,
      headline: copy.aboutClasses.headline,
      body: copy.aboutClasses.body,
      paragraphs: copy.aboutClasses.paragraphs,
      smallGroup: media("aboutClasses.smallGroup"),
      private: media("aboutClasses.private"),
      trial: media("aboutClasses.trial"),
    },
    aboutFirstVisit: {
      eyebrow: copy.aboutFirstVisit.eyebrow,
      headline: copy.aboutFirstVisit.headline,
      body: copy.aboutFirstVisit.body,
      items: details(copy.aboutFirstVisit.items),
      cta: label(copy.aboutFirstVisit.cta),
    },
    aboutInstructors: {
      headline: copy.aboutInstructors.headline,
      body: copy.aboutInstructors.body,
      paragraphs: copy.aboutInstructors.paragraphs,
      founder: media("aboutInstructors.founder"),
      senior: media("aboutInstructors.senior"),
    },
    aboutTestimonials: {
      headline: copy.aboutTestimonials.headline,
      body: copy.aboutTestimonials.body,
      testimonials: testimonials(copy.aboutTestimonials.testimonials),
      cta: label(copy.aboutTestimonials.cta),
    },
    pricing: {
      eyebrow: copy.pricing.eyebrow,
      headline: copy.pricing.headline,
      body: copy.pricing.body,
      paragraphs: copy.pricing.paragraphs,
      trialNote: copy.pricing.trialNote,
      links: labels(copy.pricing.links),
      cta: label(copy.pricing.cta),
    },
    faq: {
      headline: copy.faq.headline,
      body: copy.faq.body,
      paragraphs: copy.faq.paragraphs,
      faq: faqEntries(copy.faq.faq),
      cta: label(copy.faq.cta),
    },
    visitDetails: {
      headline: copy.visitDetails.headline,
      body: copy.visitDetails.body,
      items: details(copy.visitDetails.items),
      links: labels(copy.visitDetails.links),
      cta: label(copy.visitDetails.cta),
    },
    footer: {
      eyebrow: copy.footer.eyebrow,
      body: copy.footer.body,
      paragraphs: copy.footer.paragraphs,
      items: titles(copy.footer.items),
      links: labels(copy.footer.links),
      cta: label(copy.footer.cta),
    },
  };
}

export function siteContentValue(
  copy: IndexPageCopy = indexPageCopy,
  pageId = "index",
): SiteContentValue {
  return {
    pages: {
      [pageId]: {
        sections: pageSections(copy),
      },
    },
  };
}

export function sectionContentDocuments(
  copy: IndexPageCopy = indexPageCopy,
  pageId = "index",
): SectionContentDocument[] {
  const sections = pageSections(copy);

  return Object.entries(sections).map(([sectionId, sectionValue]) => ({
    _id: sectionDocumentId(pageId, sectionId),
    _type: SANITY_SECTION_TYPE,
    pageId,
    sectionId,
    content: { [sectionId]: sectionValue },
  }));
}

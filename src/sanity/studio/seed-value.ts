import { indexPageCopy } from "../../static-data";
import type {
  ContactCopy,
  CopyFaqEntry,
  CopyItem,
  CopyLink,
  CopyTestimonial,
  IndexPageCopy,
} from "../../static-data/types";
import { getMediaSlot } from "../../images/registry";
import { sectionDocumentId, sectionTypeName } from "../sections";

export type SectionValue = Record<string, unknown>;

export type SectionSeedDocument = SectionValue & {
  _id: string;
  _type: string;
};

function media(slotId: string): SectionValue {
  return { alt: getMediaSlot(slotId)?.alt ?? "" };
}

function details(items: readonly CopyItem[]): SectionValue[] {
  return items.map((item, index) => ({
    _key: `detail-${index}`,
    title: item.title,
    body: item.body ?? "",
  }));
}

function testimonials(items: readonly CopyTestimonial[]): SectionValue[] {
  return items.map((item, index) => ({
    _key: `testimonial-${index}`,
    quote: item.quote,
    name: item.name,
  }));
}

function faqEntries(items: readonly CopyFaqEntry[]): SectionValue[] {
  return items.map((item, index) => ({
    _key: `faq-${index}`,
    question: item.question,
    answer: item.answer,
  }));
}

function cta(link: CopyLink): SectionValue {
  return { href: link.href };
}

function contact(value: ContactCopy): SectionValue {
  return { label: value.label, href: value.href };
}

function sectionValues(copy: IndexPageCopy = indexPageCopy): Record<string, SectionValue> {
  return {
    header: {
      cta: cta(copy.header.cta),
    },
    hero: {
      eyebrow: copy.hero.eyebrow,
      headline: copy.hero.headline,
      supportLine: copy.hero.supportLine,
      cta: cta(copy.hero.cta),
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
    },
    pricing: {
      eyebrow: copy.pricing.eyebrow,
      headline: copy.pricing.headline,
      body: copy.pricing.body,
      paragraphs: copy.pricing.paragraphs,
      trialNote: copy.pricing.trialNote,
      links: copy.pricing.links.map(cta),
      cta: cta(copy.pricing.cta),
    },
    faq: {
      headline: copy.faq.headline,
      body: copy.faq.body,
      paragraphs: copy.faq.paragraphs,
      faq: faqEntries(copy.faq.faq),
    },
    visitDetails: {
      headline: copy.visitDetails.headline,
      body: copy.visitDetails.body,
      items: details(copy.visitDetails.items),
      phone: contact(copy.visitDetails.contacts.phone),
      email: contact(copy.visitDetails.contacts.email),
      cta: cta(copy.visitDetails.cta),
    },
    footer: {
      eyebrow: copy.footer.eyebrow,
      body: copy.footer.body,
      paragraphs: copy.footer.paragraphs,
      email: contact(copy.footer.contacts.email),
      instagram: contact(copy.footer.contacts.instagram),
      cta: cta(copy.footer.cta),
    },
  };
}

export function sectionValue(sectionId: string, copy: IndexPageCopy = indexPageCopy): SectionValue {
  return sectionValues(copy)[sectionId] ?? {};
}

export function sectionContentDocuments(
  copy: IndexPageCopy = indexPageCopy,
  pageId = "index",
): SectionSeedDocument[] {
  return Object.entries(sectionValues(copy)).map(([sectionId, value]) => ({
    _id: sectionDocumentId(pageId, sectionId),
    _type: sectionTypeName(pageId, sectionId),
    ...value,
  }));
}

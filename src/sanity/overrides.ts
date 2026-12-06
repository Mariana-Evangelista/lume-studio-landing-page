import type {
  AboutClassesCopy,
  AboutFirstVisitCopy,
  AboutIntroductionCopy,
  AboutInstructorsCopy,
  AboutTestimonialsCopy,
  CopyFaqEntry,
  CopyItem,
  CopyLink,
  CopyTestimonial,
  FaqCopy,
  FooterCopy,
  HeaderCopy,
  HeroCopy,
  IndexPageCopy,
  PricingCopy,
  VisitDetailsCopy,
} from "../static-data/types";
import { SANITY_ALLOWLIST } from "./allowlist";
import { readArray, readText, readTextList, toRecord } from "./validation";

function mergeLink(base: CopyLink, value: unknown, maxLength: number): CopyLink {
  const source = toRecord(value);
  return { ...base, label: readText(source.label, base.label, maxLength) };
}

function mergeLinks(
  base: readonly CopyLink[],
  value: unknown,
  maxLength: number,
): readonly CopyLink[] {
  const sources = readArray(value);
  return base.map((link, index) => mergeLink(link, sources[index], maxLength));
}

function mergeTitleItems(
  base: readonly CopyItem[],
  value: unknown,
  titleMaxLength: number,
): readonly CopyItem[] {
  const sources = readArray(value);
  return base.map((item, index) => {
    const source = toRecord(sources[index]);
    return { ...item, title: readText(source.title, item.title, titleMaxLength) };
  });
}

function mergeDetailItems(
  base: readonly CopyItem[],
  value: unknown,
  titleMaxLength: number,
  bodyMaxLength: number,
): readonly CopyItem[] {
  const sources = readArray(value);
  return base.map((item, index) => {
    const source = toRecord(sources[index]);
    return {
      ...item,
      title: readText(source.title, item.title, titleMaxLength),
      body: readText(source.body, item.body ?? "", bodyMaxLength),
    };
  });
}

function mergeTestimonials(
  base: readonly CopyTestimonial[],
  value: unknown,
  quoteMaxLength: number,
  nameMaxLength: number,
): readonly CopyTestimonial[] {
  const sources = readArray(value);
  return base.map((testimonial, index) => {
    const source = toRecord(sources[index]);
    return {
      ...testimonial,
      quote: readText(source.quote, testimonial.quote, quoteMaxLength),
      name: readText(source.name, testimonial.name, nameMaxLength),
    };
  });
}

function mergeFaqEntries(
  base: readonly CopyFaqEntry[],
  value: unknown,
  questionMaxLength: number,
  answerMaxLength: number,
): readonly CopyFaqEntry[] {
  const sources = readArray(value);
  return base.map((entry, index) => {
    const source = toRecord(sources[index]);
    return {
      ...entry,
      question: readText(source.question, entry.question, questionMaxLength),
      answer: readText(source.answer, entry.answer, answerMaxLength),
    };
  });
}

function resolveHeader(base: HeaderCopy, value: unknown): HeaderCopy {
  const source = toRecord(value);
  return {
    ...base,
    items: mergeTitleItems(base.items, source.items, SANITY_ALLOWLIST.header.itemTitle),
    links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.header.linkLabel),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.header.ctaLabel),
  };
}

function resolveHero(base: HeroCopy, value: unknown): HeroCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.hero.eyebrow),
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.hero.headline),
    supportLine: readText(source.supportLine, base.supportLine, SANITY_ALLOWLIST.hero.supportLine),
    links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.hero.linkLabel),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.hero.ctaLabel),
  };
}

function resolveAboutIntroduction(
  base: AboutIntroductionCopy,
  value: unknown,
): AboutIntroductionCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.aboutIntroduction.eyebrow),
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutIntroduction.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutIntroduction.body),
  };
}

function resolveAboutClasses(base: AboutClassesCopy, value: unknown): AboutClassesCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.aboutClasses.eyebrow),
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutClasses.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutClasses.body),
    paragraphs: readTextList(
      source.paragraphs,
      base.paragraphs,
      SANITY_ALLOWLIST.aboutClasses.paragraph,
    ),
  };
}

function resolveAboutFirstVisit(base: AboutFirstVisitCopy, value: unknown): AboutFirstVisitCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.aboutFirstVisit.eyebrow),
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutFirstVisit.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutFirstVisit.body),
    items: mergeDetailItems(
      base.items,
      source.items,
      SANITY_ALLOWLIST.aboutFirstVisit.itemTitle,
      SANITY_ALLOWLIST.aboutFirstVisit.itemBody,
    ),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.aboutFirstVisit.ctaLabel),
  };
}

function resolveAboutInstructors(base: AboutInstructorsCopy, value: unknown): AboutInstructorsCopy {
  const source = toRecord(value);
  return {
    ...base,
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutInstructors.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutInstructors.body),
    paragraphs: readTextList(
      source.paragraphs,
      base.paragraphs,
      SANITY_ALLOWLIST.aboutInstructors.paragraph,
    ),
  };
}

function resolveAboutTestimonials(
  base: AboutTestimonialsCopy,
  value: unknown,
): AboutTestimonialsCopy {
  const source = toRecord(value);
  return {
    ...base,
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutTestimonials.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutTestimonials.body),
    testimonials: mergeTestimonials(
      base.testimonials,
      source.testimonials,
      SANITY_ALLOWLIST.aboutTestimonials.quote,
      SANITY_ALLOWLIST.aboutTestimonials.name,
    ),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.aboutTestimonials.ctaLabel),
  };
}

function resolvePricing(base: PricingCopy, value: unknown): PricingCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.pricing.eyebrow),
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.pricing.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.pricing.body),
    paragraphs: readTextList(
      source.paragraphs,
      base.paragraphs,
      SANITY_ALLOWLIST.pricing.paragraph,
    ),
    trialNote: readText(source.trialNote, base.trialNote, SANITY_ALLOWLIST.pricing.trialNote),
    links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.pricing.linkLabel),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.pricing.ctaLabel),
  };
}

function resolveFaq(base: FaqCopy, value: unknown): FaqCopy {
  const source = toRecord(value);
  return {
    ...base,
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.faq.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.faq.body),
    paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.faq.paragraph),
    faq: mergeFaqEntries(
      base.faq,
      source.faq,
      SANITY_ALLOWLIST.faq.question,
      SANITY_ALLOWLIST.faq.answer,
    ),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.faq.ctaLabel),
  };
}

function resolveVisitDetails(base: VisitDetailsCopy, value: unknown): VisitDetailsCopy {
  const source = toRecord(value);
  return {
    ...base,
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.visitDetails.headline),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.visitDetails.body),
    items: mergeDetailItems(
      base.items,
      source.items,
      SANITY_ALLOWLIST.visitDetails.itemTitle,
      SANITY_ALLOWLIST.visitDetails.itemBody,
    ),
    links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.visitDetails.linkLabel),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.visitDetails.ctaLabel),
  };
}

function resolveFooter(base: FooterCopy, value: unknown): FooterCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.footer.eyebrow),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.footer.body),
    paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.footer.paragraph),
    items: mergeTitleItems(base.items, source.items, SANITY_ALLOWLIST.footer.itemTitle),
    links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.footer.linkLabel),
    cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.footer.ctaLabel),
  };
}

export function applySanityOverrides(base: IndexPageCopy, value: unknown): IndexPageCopy {
  const source = toRecord(value);
  return {
    header: resolveHeader(base.header, source.header),
    hero: resolveHero(base.hero, source.hero),
    aboutIntroduction: resolveAboutIntroduction(base.aboutIntroduction, source.aboutIntroduction),
    aboutClasses: resolveAboutClasses(base.aboutClasses, source.aboutClasses),
    aboutFirstVisit: resolveAboutFirstVisit(base.aboutFirstVisit, source.aboutFirstVisit),
    aboutInstructors: resolveAboutInstructors(base.aboutInstructors, source.aboutInstructors),
    aboutTestimonials: resolveAboutTestimonials(base.aboutTestimonials, source.aboutTestimonials),
    pricing: resolvePricing(base.pricing, source.pricing),
    faq: resolveFaq(base.faq, source.faq),
    visitDetails: resolveVisitDetails(base.visitDetails, source.visitDetails),
    footer: resolveFooter(base.footer, source.footer),
  };
}

export function applyPageOverrides(
  base: IndexPageCopy,
  document: unknown,
  pageId = "index",
): IndexPageCopy {
  const pages = toRecord(toRecord(document).pages);
  const page = toRecord(pages[pageId]);
  return applySanityOverrides(base, page.sections);
}

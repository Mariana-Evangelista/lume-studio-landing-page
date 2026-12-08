import type {
  AboutClassesCopy,
  AboutFirstVisitCopy,
  AboutIntroductionCopy,
  AboutInstructorsCopy,
  AboutTestimonialsCopy,
  ContactCopy,
  CopyFaqEntry,
  CopyItem,
  CopyLink,
  CopyTestimonial,
  ClassFormatCopy,
  FaqCopy,
  FooterCopy,
  HeaderCopy,
  HeroCopy,
  IndexPageCopy,
  InstructorCopy,
  PricingCopy,
  PricingPlanCopy,
  VisitDetailsCopy,
} from "../static-data/types";
import { SANITY_ALLOWLIST } from "./allowlist";
import { isAmount, isPeriod, isValidContactLabel, type ContactKind } from "./formats";
import { readArray, readHref, readText, readTextList, toRecord } from "./validation";

function mergeCta(base: CopyLink, value: unknown): CopyLink {
  const source = toRecord(value);
  return { ...base, href: readHref(source.href, base.href) };
}

function mergeCtaList(base: readonly CopyLink[], value: unknown): readonly CopyLink[] {
  const sources = readArray(value);
  return base.map((link, index) => mergeCta(link, sources[index]));
}

function mergeContact(base: ContactCopy, value: unknown, kind: ContactKind): ContactCopy {
  const source = toRecord(value);
  return {
    ...base,
    label: readText(source.label, base.label, SANITY_ALLOWLIST.contactLabel, (candidate) =>
      isValidContactLabel(kind, candidate),
    ),
    href: readHref(source.href, base.href),
  };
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

function mergeClassFormats(
  base: readonly ClassFormatCopy[],
  value: unknown,
  titleMaxLength: number,
  descriptionMaxLength: number,
): readonly ClassFormatCopy[] {
  const sources = readArray(value);
  return base.map((format, index) => {
    const source = toRecord(sources[index]);
    return {
      ...format,
      title: readText(source.title, format.title, titleMaxLength),
      description: readText(source.description, format.description, descriptionMaxLength),
    };
  });
}

function mergeInstructors(
  base: readonly InstructorCopy[],
  value: unknown,
  nameMaxLength: number,
  roleMaxLength: number,
  descriptionMaxLength: number,
): readonly InstructorCopy[] {
  const sources = readArray(value);
  return base.map((instructor, index) => {
    const source = toRecord(sources[index]);
    return {
      ...instructor,
      name: readText(source.name, instructor.name, nameMaxLength),
      role: readText(source.role, instructor.role, roleMaxLength),
      description: readText(source.description, instructor.description, descriptionMaxLength),
    };
  });
}

function mergePricingPlans(
  base: readonly PricingPlanCopy[],
  value: unknown,
): readonly PricingPlanCopy[] {
  const sources = readArray(value);
  return base.map((plan, index) => {
    const source = toRecord(sources[index]);
    return {
      ...plan,
      name: readText(source.name, plan.name, SANITY_ALLOWLIST.pricing.planName),
      description: readText(
        source.description,
        plan.description,
        SANITY_ALLOWLIST.pricing.planDescription,
      ),
      detail: readText(source.detail, plan.detail, SANITY_ALLOWLIST.pricing.planDetail),
      amount: readText(source.amount, plan.amount, SANITY_ALLOWLIST.pricing.planAmount, isAmount),
      period: readText(source.period, plan.period, SANITY_ALLOWLIST.pricing.planPeriod, isPeriod),
    };
  });
}

function resolveHeader(base: HeaderCopy, value: unknown): HeaderCopy {
  const source = toRecord(value);
  return {
    ...base,
    cta: mergeCta(base.cta, source.cta),
  };
}

function resolveHero(base: HeroCopy, value: unknown): HeroCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.hero.eyebrow),
    headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.hero.headline),
    supportLine: readText(source.supportLine, base.supportLine, SANITY_ALLOWLIST.hero.supportLine),
    cta: mergeCta(base.cta, source.cta),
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
    formats: mergeClassFormats(
      base.formats,
      source.formats,
      SANITY_ALLOWLIST.aboutClasses.formatTitle,
      SANITY_ALLOWLIST.aboutClasses.formatDescription,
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
    instructors: mergeInstructors(
      base.instructors,
      source.instructors,
      SANITY_ALLOWLIST.aboutInstructors.instructorName,
      SANITY_ALLOWLIST.aboutInstructors.instructorRole,
      SANITY_ALLOWLIST.aboutInstructors.instructorDescription,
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
    plans: mergePricingPlans(base.plans, source.plans),
    links: mergeCtaList(base.links, source.links),
    cta: mergeCta(base.cta, source.cta),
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
    contacts: {
      phone: mergeContact(base.contacts.phone, source.phone, "phone"),
      email: mergeContact(base.contacts.email, source.email, "email"),
    },
    cta: mergeCta(base.cta, source.cta),
  };
}

function resolveFooter(base: FooterCopy, value: unknown): FooterCopy {
  const source = toRecord(value);
  return {
    ...base,
    eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.footer.eyebrow),
    body: readText(source.body, base.body, SANITY_ALLOWLIST.footer.body),
    paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.footer.paragraph),
    contacts: {
      email: mergeContact(base.contacts.email, source.email, "email"),
      instagram: mergeContact(base.contacts.instagram, source.instagram, "instagram"),
    },
    cta: mergeCta(base.cta, source.cta),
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

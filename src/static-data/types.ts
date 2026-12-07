export type CopyValue =
  string | number | boolean | null | readonly CopyValue[] | { readonly [key: string]: CopyValue };

export type SiteContent = { readonly [key: string]: CopyValue };

export type PageDefinition = {
  readonly id: string;
  readonly path: string;
  readonly name: string;
  readonly sections: readonly string[];
  readonly locale: string;
};

export type CopyLink = {
  readonly label: string;
  readonly href: string;
};

export type ContactCopy = {
  readonly title: string;
  readonly label: string;
  readonly href: string;
};

export type ClassFormatCopy = {
  readonly title: string;
  readonly description: string;
};

export type InstructorCopy = {
  readonly name: string;
  readonly role: string;
  readonly description: string;
};

export type PricingPlanCopy = {
  readonly name: string;
  readonly description: string;
  readonly detail: string;
  readonly amount: string;
  readonly period: string;
};

export type CopyItem = {
  readonly title: string;
  readonly body?: string;
  readonly meta?: string;
};

export type CopyTestimonial = {
  readonly quote: string;
  readonly name: string;
};

export type CopyFaqEntry = {
  readonly question: string;
  readonly answer: string;
};

export type HeaderLabels = {
  readonly primaryNav: string;
  readonly mobileNav: string;
  readonly about: string;
  readonly menu: string;
  readonly openMenu: string;
  readonly closeMenu: string;
};

export type HeaderCopy = {
  readonly items: readonly CopyItem[];
  readonly links: readonly CopyLink[];
  readonly cta: CopyLink;
  readonly primaryLinks: readonly string[];
  readonly labels: HeaderLabels;
  readonly ariaLabels: readonly string[];
  readonly texts: readonly string[];
};

export type FilmControlCopy = {
  readonly playLabel: string;
  readonly pauseLabel: string;
};

export type HeroCopy = {
  readonly eyebrow: string;
  readonly headline: string;
  readonly supportLine: string;
  readonly filmDescription: string;
  readonly links: readonly CopyLink[];
  readonly cta: CopyLink;
  readonly texts: readonly string[];
  readonly filmControl: FilmControlCopy;
};

export type AboutIntroductionCopy = {
  readonly eyebrow: string;
  readonly headline: string;
  readonly body: string;
  readonly mediaAlt: readonly string[];
  readonly texts: readonly string[];
};

export type AboutClassesCopy = {
  readonly eyebrow: string;
  readonly headline: string;
  readonly body: string;
  readonly paragraphs: readonly string[];
  readonly formats: readonly ClassFormatCopy[];
  readonly mediaAlt: readonly string[];
  readonly texts: readonly string[];
};

export type AboutFirstVisitCopy = {
  readonly eyebrow: string;
  readonly headline: string;
  readonly body: string;
  readonly items: readonly CopyItem[];
  readonly texts: readonly string[];
};

export type AboutInstructorsCopy = {
  readonly headline: string;
  readonly body: string;
  readonly paragraphs: readonly string[];
  readonly instructors: readonly InstructorCopy[];
  readonly mediaAlt: readonly string[];
  readonly texts: readonly string[];
};

export type AboutTestimonialsCopy = {
  readonly headline: string;
  readonly body: string;
  readonly testimonials: readonly CopyTestimonial[];
  readonly texts: readonly string[];
};

export type PricingCopy = {
  readonly eyebrow: string;
  readonly headline: string;
  readonly body: string;
  readonly paragraphs: readonly string[];
  readonly trialNote: string;
  readonly plans: readonly PricingPlanCopy[];
  readonly links: readonly CopyLink[];
  readonly cta: CopyLink;
  readonly texts: readonly string[];
};

export type FaqCopy = {
  readonly headline: string;
  readonly body: string;
  readonly paragraphs: readonly string[];
  readonly faq: readonly CopyFaqEntry[];
  readonly texts: readonly string[];
};

export type VisitDetailsCopy = {
  readonly headline: string;
  readonly body: string;
  readonly items: readonly CopyItem[];
  readonly contacts: {
    readonly phone: ContactCopy;
    readonly email: ContactCopy;
  };
  readonly cta: CopyLink;
  readonly mediaAlt: readonly string[];
  readonly texts: readonly string[];
};

export type FooterCopy = {
  readonly eyebrow: string;
  readonly body: string;
  readonly paragraphs: readonly string[];
  readonly items: readonly CopyItem[];
  readonly contacts: {
    readonly email: ContactCopy;
    readonly instagram: ContactCopy;
  };
  readonly cta: CopyLink;
  readonly navigationLabel: string;
  readonly exploreLabel: string;
  readonly aboutLabel: string;
  readonly exploreLinks: readonly string[];
  readonly aboutLinks: readonly string[];
  readonly copyright: string;
  readonly disclosure: string;
  readonly ariaLabels: readonly string[];
  readonly texts: readonly string[];
};

export type IndexPageCopy = {
  readonly header: HeaderCopy;
  readonly hero: HeroCopy;
  readonly aboutIntroduction: AboutIntroductionCopy;
  readonly aboutClasses: AboutClassesCopy;
  readonly aboutFirstVisit: AboutFirstVisitCopy;
  readonly aboutInstructors: AboutInstructorsCopy;
  readonly aboutTestimonials: AboutTestimonialsCopy;
  readonly pricing: PricingCopy;
  readonly faq: FaqCopy;
  readonly visitDetails: VisitDetailsCopy;
  readonly footer: FooterCopy;
};

export type NotFoundCopy = {
  readonly title: string;
  readonly description: string;
  readonly backHome: string;
};

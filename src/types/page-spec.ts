/**
 * Typed contract for page-spec.json.
 *
 * The JSON file is the single source of truth for structure, copy and brand
 * tokens. `src/config/page-spec.schema.ts` validates the file against this
 * contract at build time, and `src/i18n/page-spec.ts` exposes the validated
 * value to copy modules.
 */

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue =
  | JsonPrimitive
  | { readonly [key: string]: JsonValue }
  | readonly JsonValue[];

export type StructuredData = Readonly<Record<string, JsonValue>>;

export type SiteType = "landing" | "institutional";

export interface PageSpecProject {
  readonly id: string;
  readonly name: string;
  readonly language: string;
  readonly baseUrl: string;
  readonly siteType: SiteType;
}

export interface BrandColors {
  readonly primary: string;
  readonly "primary-foreground": string;
  readonly "primary-deep": string;
  readonly "primary-soft": string;
  readonly surface: string;
  readonly "surface-raised": string;
  readonly "surface-warm": string;
  readonly muted: string;
  readonly "muted-foreground": string;
  readonly foreground: string;
  readonly border: string;
  readonly error: string;
  readonly "video-overlay": string;
}

export interface BrandTypography {
  readonly sans: string;
  readonly serif: string;
  readonly mono: string;
  readonly rules: string;
}

export interface BrandRadii {
  readonly none: string;
  readonly sm: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
  readonly full: string;
}

export interface BrandSpacing {
  readonly "0": string;
  readonly "0.5": string;
  readonly "1": string;
  readonly "2": string;
  readonly "3": string;
  readonly "4": string;
  readonly "5": string;
  readonly "6": string;
  readonly "8": string;
  readonly "10": string;
  readonly "12": string;
  readonly "16": string;
  readonly "20": string;
  readonly "24": string;
  readonly "32": string;
}

export interface BrandShadows {
  readonly xs: string;
  readonly sm: string;
  readonly md: string;
  readonly lg: string;
}

export interface BrandTokens {
  readonly colors: BrandColors;
  readonly typography: BrandTypography;
  readonly radii: BrandRadii;
  readonly spacing: BrandSpacing;
  readonly shadows: BrandShadows;
}

export interface PageSpecBrand {
  readonly tokens: BrandTokens;
  readonly fonts: readonly string[];
}

export interface HeaderAboutMenuCopy {
  readonly label: string;
  readonly items: readonly string[];
}

export interface HeaderDesktopNavigationCopy {
  readonly home: string;
  readonly aboutUs: HeaderAboutMenuCopy;
  readonly pricing: string;
  readonly faq: string;
}

export interface HeaderMobileMenuCopy {
  readonly openLabel: string;
  readonly items: readonly string[];
  readonly cta: string;
}

export interface HeaderCopy {
  readonly brand: string;
  readonly desktopNavigation: HeaderDesktopNavigationCopy;
  readonly cta: string;
  readonly mobileMenu: HeaderMobileMenuCopy;
}

export interface HeroActionsCopy {
  readonly primaryCta: string;
  readonly secondaryCta: string;
}

export interface HeroCopy {
  readonly eyebrow: string;
  readonly mainText: string;
  readonly supportingText: string;
  readonly actions: HeroActionsCopy;
}

export interface AboutIntroductionCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly subheading: string;
  readonly lead: string;
  readonly body: readonly string[];
  readonly imageAlt: string;
}

export interface ClassCardCopy {
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly cta: string;
  readonly imageAlt: string;
}

export interface AboutClassesCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly classCards: readonly ClassCardCopy[];
}

export interface FirstVisitStepCopy {
  readonly number: string;
  readonly title: string;
  readonly description: string;
}

export interface AboutFirstVisitCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly steps: readonly FirstVisitStepCopy[];
}

export interface InstructorCopy {
  readonly name: string;
  readonly role: string;
  readonly bio: string;
  readonly imageAlt: string;
}

export interface AboutInstructorsCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly instructors: readonly InstructorCopy[];
}

export interface TestimonialQuoteCopy {
  readonly text: string;
  readonly attribution: string;
}

export interface AboutTestimonialsCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly conceptNote: string;
  readonly quotes: readonly TestimonialQuoteCopy[];
}

export interface PricingPlanCopy {
  readonly badge?: string;
  readonly label: string;
  readonly title: string;
  readonly price: string;
  readonly period: string;
  readonly description: string;
  readonly option: string;
  readonly cta: string;
}

export interface PricingCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly plans: readonly PricingPlanCopy[];
  readonly disclaimer: string;
}

export interface FaqItemCopy {
  readonly question: string;
  readonly answer: string;
}

export interface FaqCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly items: readonly FaqItemCopy[];
}

export interface VisitHoursCopy {
  readonly label: string;
  readonly mondayToFriday: string;
  readonly saturday: string;
  readonly sunday: string;
}

export interface VisitStudioCopy {
  readonly label: string;
  readonly address: string;
  readonly note: string;
}

export interface VisitContactCopy {
  readonly label: string;
  readonly value: string;
}

export interface VisitMapCopy {
  readonly alt: string;
  readonly studioLabel: string;
  readonly streetLabel: string;
  readonly placeholderLabel: string;
}

export interface VisitDetailsCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly hours: VisitHoursCopy;
  readonly studio: VisitStudioCopy;
  readonly email: VisitContactCopy;
  readonly instagram: VisitContactCopy;
  readonly map: VisitMapCopy;
}

export interface FooterLinkGroupCopy {
  readonly heading: string;
  readonly items: readonly string[];
}

export interface FooterContactCopy {
  readonly heading: string;
  readonly socialLinks: readonly string[];
  readonly email: string;
  readonly instagram: string;
  readonly cta: string;
}

export interface FooterCopy {
  readonly brand: string;
  readonly promise: string;
  readonly studioLinks: FooterLinkGroupCopy;
  readonly aboutLinks: FooterLinkGroupCopy;
  readonly contact: FooterContactCopy;
  readonly copyright: string;
  readonly legalLinks: readonly string[];
}

/** Copy shapes keyed by the section id used in page-spec.json. */
export interface SectionCopyMap {
  readonly header: HeaderCopy;
  readonly hero: HeroCopy;
  readonly "about-introduction": AboutIntroductionCopy;
  readonly "about-classes": AboutClassesCopy;
  readonly "about-first-visit": AboutFirstVisitCopy;
  readonly "about-instructors": AboutInstructorsCopy;
  readonly "about-testimonials": AboutTestimonialsCopy;
  readonly pricing: PricingCopy;
  readonly faq: FaqCopy;
  readonly "visit-details": VisitDetailsCopy;
  readonly footer: FooterCopy;
}

export type SectionId = keyof SectionCopyMap;

export type SectionCopy<Id extends SectionId> = SectionCopyMap[Id];

export interface BoundingBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PageSpecSection<Id extends SectionId = SectionId> {
  readonly id: Id;
  readonly type: string;
  readonly order: number;
  readonly copy: SectionCopyMap[Id];
  readonly responsive: Readonly<Record<string, JsonValue>>;
  readonly boundingBox?: BoundingBox;
}

/**
 * Distributive union of every section variant, so `section.id` narrows the
 * matching copy shape instead of widening to the union of all sections.
 */
export type PageSpecSections = {
  readonly [Id in SectionId]: PageSpecSection<Id>;
}[SectionId];

export interface PageSpecSeo {
  readonly title: string;
  readonly description: string;
  readonly canonical: string;
  readonly keywords: readonly string[];
  readonly translations?: Readonly<Record<string, string>>;
  readonly ogImage: string;
  readonly structuredData: readonly StructuredData[];
  readonly robots: string;
}

export interface PageSpecPage {
  readonly id: string;
  readonly path: string;
  readonly name: string;
  readonly sections: readonly PageSpecSections[];
  readonly seo?: PageSpecSeo;
}

export interface PageSpecContent {
  readonly sections: readonly PageSpecSections[];
  readonly pages: readonly PageSpecPage[];
}

export type BehaviorTrigger =
  | "click"
  | "submit"
  | "scroll"
  | "hover"
  | "load"
  | "timer"
  | "visible";

export interface PageSpecBehavior {
  readonly id: string;
  readonly precondition?: string;
  readonly trigger: BehaviorTrigger;
  readonly target: string;
  readonly action: string;
  readonly expectedResult: string;
  readonly accessibilityAssertion?: string;
  readonly analyticsEvent?: string;
}

export type AssetType = "image" | "video";

export interface PageSpecAsset {
  readonly id: string;
  readonly path: string;
  readonly type: AssetType;
  readonly alt: string;
  readonly usage: string;
  readonly license: string;
}

export interface NotFoundCopy {
  readonly title: string;
  readonly message: string;
  readonly homeCta: string;
}

export interface PageSpecNotFound {
  readonly copy: Readonly<Record<string, NotFoundCopy>>;
}

export interface SanityIntegration {
  readonly projectId?: string;
  readonly dataset?: string;
  readonly apiVersion: string;
  readonly studioUrl?: string;
  readonly readTokenEnv: string;
  readonly writeTokenEnv: string;
  readonly previewSecretEnv: string;
}

export interface PageSpecIntegrations {
  readonly sanity?: SanityIntegration;
}

export interface PageSpecAcceptance {
  readonly routes: readonly string[];
  readonly requiredSelectors: readonly string[];
  readonly visualTolerance: number;
  readonly maxRepairAttempts: number;
}

export interface PageSpec {
  readonly project: PageSpecProject;
  readonly brand: PageSpecBrand;
  readonly content: PageSpecContent;
  readonly behaviors: readonly PageSpecBehavior[];
  readonly assets: readonly PageSpecAsset[];
  readonly seo: PageSpecSeo;
  readonly notFound: PageSpecNotFound;
  readonly integrations: PageSpecIntegrations;
  readonly acceptance: PageSpecAcceptance;
}

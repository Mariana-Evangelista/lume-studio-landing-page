import { z } from "zod";
import type { JsonValue } from "../types/page-spec";

/**
 * Runtime mirror of `src/types/page-spec.ts`.
 *
 * `src/config/page-spec.ts` parses page-spec.json with this schema at module
 * load time, so a broken contract stops the build with a readable path to the
 * offending field instead of rendering missing copy.
 */

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const responsiveSchema = z.record(z.string(), jsonValueSchema);

/** Strict objects make unknown or misspelled page-spec fields fail the build. */
const object = z.strictObject;

const text = z.string().min(1);
const textList = z.array(text);

const projectSchema = object({
  id: text,
  name: text,
  language: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/, "Use a BCP 47 locale such as en-US"),
  baseUrl: z.url(),
  siteType: z.enum(["landing", "institutional"]),
});

const brandSchema = object({
  tokens: object({
    colors: object({
      primary: text,
      "primary-foreground": text,
      "primary-deep": text,
      "primary-soft": text,
      surface: text,
      "surface-raised": text,
      "surface-warm": text,
      muted: text,
      "muted-foreground": text,
      foreground: text,
      border: text,
      error: text,
      "video-overlay": text,
    }),
    typography: object({
      sans: text,
      serif: text,
      mono: text,
      rules: text,
    }),
    radii: object({
      none: text,
      sm: text,
      md: text,
      lg: text,
      xl: text,
      full: text,
    }),
    spacing: object({
      "0": text,
      "0.5": text,
      "1": text,
      "2": text,
      "3": text,
      "4": text,
      "5": text,
      "6": text,
      "8": text,
      "10": text,
      "12": text,
      "16": text,
      "20": text,
      "24": text,
      "32": text,
    }),
    shadows: object({
      xs: text,
      sm: text,
      md: text,
      lg: text,
    }),
  }),
  fonts: textList,
});

const headerCopySchema = object({
  brand: text,
  desktopNavigation: object({
    home: text,
    aboutUs: object({
      label: text,
      items: textList,
    }),
    pricing: text,
    faq: text,
  }),
  cta: text,
  mobileMenu: object({
    openLabel: text,
    items: textList,
    cta: text,
  }),
});

const heroCopySchema = object({
  eyebrow: text,
  mainText: text,
  supportingText: text,
  actions: object({
    primaryCta: text,
    secondaryCta: text,
  }),
});

const aboutIntroductionCopySchema = object({
  eyebrow: text,
  heading: text,
  subheading: text,
  lead: text,
  body: textList,
  imageAlt: text,
});

const classCardCopySchema = object({
  number: text,
  title: text,
  description: text,
  cta: text,
  imageAlt: text,
});

const aboutClassesCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  classCards: z.array(classCardCopySchema).min(1),
});

const firstVisitStepCopySchema = object({
  number: text,
  title: text,
  description: text,
});

const aboutFirstVisitCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  steps: z.array(firstVisitStepCopySchema).min(1),
});

const instructorCopySchema = object({
  name: text,
  role: text,
  bio: text,
  imageAlt: text,
});

const aboutInstructorsCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  instructors: z.array(instructorCopySchema).min(1),
});

const testimonialQuoteCopySchema = object({
  text,
  attribution: text,
});

const aboutTestimonialsCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  conceptNote: text,
  quotes: z.array(testimonialQuoteCopySchema).min(1),
});

const pricingPlanCopySchema = object({
  badge: text.optional(),
  label: text,
  title: text,
  price: text,
  period: text,
  description: text,
  option: text,
  cta: text,
});

const pricingCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  plans: z.array(pricingPlanCopySchema).min(1),
  disclaimer: text,
});

const faqItemCopySchema = object({
  question: text,
  answer: text,
});

const faqCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  items: z.array(faqItemCopySchema).min(1),
});

const visitDetailsCopySchema = object({
  eyebrow: text,
  heading: text,
  intro: text,
  hours: object({
    label: text,
    mondayToFriday: text,
    saturday: text,
    sunday: text,
  }),
  studio: object({
    label: text,
    address: text,
    note: text,
  }),
  email: object({
    label: text,
    value: text,
  }),
  instagram: object({
    label: text,
    value: text,
  }),
  map: object({
    alt: text,
    studioLabel: text,
    streetLabel: text,
    placeholderLabel: text,
  }),
});

const footerCopySchema = object({
  brand: text,
  promise: text,
  studioLinks: object({
    heading: text,
    items: textList,
  }),
  aboutLinks: object({
    heading: text,
    items: textList,
  }),
  contact: object({
    heading: text,
    socialLinks: textList,
    email: text,
    instagram: text,
    cta: text,
  }),
  copyright: text,
  legalLinks: textList,
});

const boundingBoxSchema = object({
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

const sectionBase = {
  type: text,
  order: z.number().int().nonnegative(),
  responsive: responsiveSchema,
  boundingBox: boundingBoxSchema.optional(),
};

const headerSectionSchema = object({
  id: z.literal("header"),
  ...sectionBase,
  copy: headerCopySchema,
});

const heroSectionSchema = object({
  id: z.literal("hero"),
  ...sectionBase,
  copy: heroCopySchema,
});

const aboutIntroductionSectionSchema = object({
  id: z.literal("about-introduction"),
  ...sectionBase,
  copy: aboutIntroductionCopySchema,
});

const aboutClassesSectionSchema = object({
  id: z.literal("about-classes"),
  ...sectionBase,
  copy: aboutClassesCopySchema,
});

const aboutFirstVisitSectionSchema = object({
  id: z.literal("about-first-visit"),
  ...sectionBase,
  copy: aboutFirstVisitCopySchema,
});

const aboutInstructorsSectionSchema = object({
  id: z.literal("about-instructors"),
  ...sectionBase,
  copy: aboutInstructorsCopySchema,
});

const aboutTestimonialsSectionSchema = object({
  id: z.literal("about-testimonials"),
  ...sectionBase,
  copy: aboutTestimonialsCopySchema,
});

const pricingSectionSchema = object({
  id: z.literal("pricing"),
  ...sectionBase,
  copy: pricingCopySchema,
});

const faqSectionSchema = object({
  id: z.literal("faq"),
  ...sectionBase,
  copy: faqCopySchema,
});

const visitDetailsSectionSchema = object({
  id: z.literal("visit-details"),
  ...sectionBase,
  copy: visitDetailsCopySchema,
});

const footerSectionSchema = object({
  id: z.literal("footer"),
  ...sectionBase,
  copy: footerCopySchema,
});

export const sectionSchema = z.discriminatedUnion("id", [
  headerSectionSchema,
  heroSectionSchema,
  aboutIntroductionSectionSchema,
  aboutClassesSectionSchema,
  aboutFirstVisitSectionSchema,
  aboutInstructorsSectionSchema,
  aboutTestimonialsSectionSchema,
  pricingSectionSchema,
  faqSectionSchema,
  visitDetailsSectionSchema,
  footerSectionSchema,
]);

const structuredDataSchema = z.record(z.string(), jsonValueSchema);

const seoSchema = object({
  title: text,
  description: text,
  canonical: z.url().refine((value) => value.endsWith("/"), {
    message: "canonical must end with a trailing slash",
  }),
  keywords: textList,
  translations: z.record(z.string(), z.string()).optional(),
  ogImage: text,
  structuredData: z.array(structuredDataSchema),
  robots: text,
});

const pageSchema = object({
  id: text,
  path: z.string().startsWith("/"),
  name: text,
  sections: z.array(sectionSchema),
  seo: seoSchema.optional(),
});

const contentSchema = object({
  sections: z.array(sectionSchema),
  // Landing pages omit `pages`; institutional sites provide it.
  pages: z.array(pageSchema).default([]),
});

const behaviorSchema = object({
  id: text,
  precondition: text.optional(),
  trigger: z.enum([
    "click",
    "submit",
    "scroll",
    "hover",
    "load",
    "timer",
    "visible",
  ]),
  target: text,
  action: text,
  expectedResult: text,
  accessibilityAssertion: text.optional(),
  analyticsEvent: text.optional(),
});

const assetSchema = object({
  id: text,
  path: text,
  type: z.enum(["image", "video"]),
  alt: z.string(),
  usage: text,
  license: text,
});

const notFoundSchema = object({
  copy: z
    .record(
      z.string(),
      object({
        title: text,
        message: text,
        homeCta: text,
      }),
    )
    .refine((copy) => Object.keys(copy).length > 0, {
      message: "notFound.copy must define at least one locale",
    }),
});

const integrationsSchema = object({
  sanity: z
    .object({
      projectId: text.optional(),
      dataset: text.optional(),
      apiVersion: text,
      studioUrl: z.url().optional(),
      readTokenEnv: text,
      writeTokenEnv: text,
      previewSecretEnv: text,
    })
    .optional(),
});

const acceptanceSchema = object({
  routes: z.array(z.string().startsWith("/")).min(1),
  requiredSelectors: textList,
  visualTolerance: z.number().min(0).max(1),
  maxRepairAttempts: z.number().int().positive(),
});

const visualReferenceSchema = object({
  imagePath: text,
  viewport: object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  notes: textList,
});

const librariesSchema = object({
  allowed: textList,
  forbidden: textList,
});

const skillRefSchema = object({
  id: text,
  path: text,
  purpose: text,
  required: z.boolean(),
});

const implementationSchema = z.looseObject({});

export const pageSpecSchema = z
  .looseObject({
    project: projectSchema,
    visualReference: visualReferenceSchema,
    brand: brandSchema,
    content: contentSchema,
    behaviors: z.array(behaviorSchema),
    assets: z.array(assetSchema),
    libraries: librariesSchema,
    skills: z.array(skillRefSchema),
    seo: seoSchema,
    notFound: notFoundSchema,
    integrations: integrationsSchema,
    acceptance: acceptanceSchema,
    implementation: implementationSchema,
  })
  .superRefine((spec, ctx) => {
    const seenSectionIds = new Set<string>();

    spec.content.sections.forEach((section, index) => {
      if (seenSectionIds.has(section.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["content", "sections", index, "id"],
          message: `Duplicate section id "${section.id}"`,
        });
      }
      seenSectionIds.add(section.id);
    });

    const routes = spec.acceptance.routes;

    if (!routes.includes("/")) {
      ctx.addIssue({
        code: "custom",
        path: ["acceptance", "routes"],
        message: 'acceptance.routes must include the home route "/"',
      });
    }

    if (new Set(routes).size !== routes.length) {
      ctx.addIssue({
        code: "custom",
        path: ["acceptance", "routes"],
        message: "acceptance.routes must not contain duplicates",
      });
    }

    spec.content.pages.forEach((page, index) => {
      if (!routes.includes(page.path)) {
        ctx.addIssue({
          code: "custom",
          path: ["content", "pages", index, "path"],
          message: `Page path "${page.path}" must also appear in acceptance.routes`,
        });
      }
    });
  });

/** Formats Zod issues as stable, readable lines for build failures. */
export const formatPageSpecIssues = (error: z.ZodError): string =>
  error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `- ${path}: ${issue.message}`;
    })
    .join("\n");

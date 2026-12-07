import type { FieldDefinition } from "sanity";
import { mediaRegistry } from "../../../images/registry";
import { SANITY_ALLOWLIST } from "../../allowlist";
import {
  classFormatListField,
  contactField,
  ctaField,
  ctaListField,
  detailListField,
  faqListField,
  instructorListField,
  mediaField,
  paragraphListField,
  pricingPlanListField,
  stringField,
  testimonialListField,
  textField,
} from "./fields";

const MEDIA_TITLES: Record<string, Record<string, string>> = {
  aboutIntroduction: { studio: "Studio image" },
  aboutClasses: { smallGroup: "Small group", private: "Private session", trial: "Trial class" },
  aboutInstructors: { founder: "Founder portrait", senior: "Senior instructor portrait" },
};

function mediaFields(section: string) {
  const prefix = `pages.index.sections.${section}.`;

  return mediaRegistry
    .filter((slot) => slot.pageId === "index" && slot.field.startsWith(prefix))
    .map((slot) => {
      const name = slot.field.slice(prefix.length);
      const title = MEDIA_TITLES[section]?.[name] ?? name;
      return mediaField(name, title, slot.alt, slot.decorative === true, slot.kind, slot.id);
    });
}

const sectionFieldMap: Record<string, FieldDefinition[]> = {
  header: [ctaField()],
  hero: [
    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.hero.eyebrow),
    stringField("headline", "Headline", SANITY_ALLOWLIST.hero.headline),
    textField("supportLine", "Support line", SANITY_ALLOWLIST.hero.supportLine),
    ctaField(),
  ],
  aboutIntroduction: [
    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutIntroduction.eyebrow),
    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutIntroduction.headline),
    textField("body", "Body", SANITY_ALLOWLIST.aboutIntroduction.body),
    ...mediaFields("aboutIntroduction"),
  ],
  aboutClasses: [
    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutClasses.eyebrow),
    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutClasses.headline),
    classFormatListField(
      "formats",
      "Class formats",
      SANITY_ALLOWLIST.aboutClasses.formatTitle,
      SANITY_ALLOWLIST.aboutClasses.formatDescription,
    ),
    ...mediaFields("aboutClasses"),
  ],
  aboutFirstVisit: [
    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutFirstVisit.eyebrow),
    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutFirstVisit.headline),
    textField("body", "Body", SANITY_ALLOWLIST.aboutFirstVisit.body),
    detailListField(
      "items",
      "Steps",
      SANITY_ALLOWLIST.aboutFirstVisit.itemTitle,
      SANITY_ALLOWLIST.aboutFirstVisit.itemBody,
    ),
  ],
  aboutInstructors: [
    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutInstructors.headline),
    instructorListField(
      "instructors",
      "Instructors",
      SANITY_ALLOWLIST.aboutInstructors.instructorName,
      SANITY_ALLOWLIST.aboutInstructors.instructorRole,
      SANITY_ALLOWLIST.aboutInstructors.instructorDescription,
    ),
    ...mediaFields("aboutInstructors"),
  ],
  aboutTestimonials: [
    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutTestimonials.headline),
    textField("body", "Body", SANITY_ALLOWLIST.aboutTestimonials.body),
    testimonialListField(
      "testimonials",
      "Testimonials",
      SANITY_ALLOWLIST.aboutTestimonials.quote,
      SANITY_ALLOWLIST.aboutTestimonials.name,
    ),
  ],
  pricing: [
    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.pricing.eyebrow),
    stringField("headline", "Headline", SANITY_ALLOWLIST.pricing.headline),
    textField("body", "Body", SANITY_ALLOWLIST.pricing.body),
    paragraphListField("paragraphs", "Paragraphs", SANITY_ALLOWLIST.pricing.paragraph),
    textField("trialNote", "Trial note", SANITY_ALLOWLIST.pricing.trialNote),
    pricingPlanListField("plans", "Plans", {
      name: SANITY_ALLOWLIST.pricing.planName,
      description: SANITY_ALLOWLIST.pricing.planDescription,
      detail: SANITY_ALLOWLIST.pricing.planDetail,
      amount: SANITY_ALLOWLIST.pricing.planAmount,
      period: SANITY_ALLOWLIST.pricing.planPeriod,
    }),
    ctaListField("links", "Plan CTA destinations"),
    ctaField(),
  ],
  faq: [
    stringField("headline", "Headline", SANITY_ALLOWLIST.faq.headline),
    textField("body", "Body", SANITY_ALLOWLIST.faq.body),
    paragraphListField("paragraphs", "Paragraphs", SANITY_ALLOWLIST.faq.paragraph),
    faqListField("faq", "Questions", SANITY_ALLOWLIST.faq.question, SANITY_ALLOWLIST.faq.answer),
  ],
  visitDetails: [
    stringField("headline", "Headline", SANITY_ALLOWLIST.visitDetails.headline),
    textField("body", "Body", SANITY_ALLOWLIST.visitDetails.body),
    detailListField(
      "items",
      "Details",
      SANITY_ALLOWLIST.visitDetails.itemTitle,
      SANITY_ALLOWLIST.visitDetails.itemBody,
    ),
    contactField("phone", "Phone"),
    contactField("email", "Email"),
    ctaField(),
  ],
  footer: [
    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.footer.eyebrow),
    textField("body", "Body", SANITY_ALLOWLIST.footer.body),
    paragraphListField("paragraphs", "Paragraphs", SANITY_ALLOWLIST.footer.paragraph),
    contactField("email", "Contact email"),
    contactField("instagram", "Instagram"),
    ctaField(),
  ],
};

export function sectionFields(sectionId: string): FieldDefinition[] {
  return sectionFieldMap[sectionId] ?? [];
}

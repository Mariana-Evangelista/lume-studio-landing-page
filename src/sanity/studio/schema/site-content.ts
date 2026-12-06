import { defineField, defineType } from "sanity";
import { mediaRegistry } from "../../../images/registry";
import { SANITY_ALLOWLIST } from "../../allowlist";
import { DeploymentStatusBanner } from "../deployment-status-banner";
import { siteContentValue } from "../seed-value";
import {
  detailListField,
  faqListField,
  labelField,
  labelListField,
  mediaField,
  paragraphListField,
  stringField,
  testimonialListField,
  textField,
  titleListField,
} from "./fields";

const MEDIA_TITLES: Record<string, Record<string, string>> = {
  hero: { poster: "Poster", still: "Still" },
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
      return mediaField(name, title, slot.alt, slot.decorative === true, slot.kind);
    });
}

export const siteContent = defineType({
  name: "siteContent",
  title: "Site content",
  type: "document",
  initialValue: siteContentValue(),
  fields: [
    defineField({
      name: "deploymentStatus",
      title: "Deployment status",
      type: "string",
      readOnly: true,
      description:
        "Latest publish, test and deploy status written by the Sanity relay and deploy workflow.",
      components: { input: DeploymentStatusBanner },
    }),
    defineField({
      name: "pages",
      title: "Pages",
      type: "object",
      fields: [
        defineField({
          name: "index",
          title: "Home",
          type: "object",
          fields: [
            defineField({
              name: "sections",
              title: "Sections",
              type: "object",
              groups: [
                { name: "header", title: "Header", default: true },
                { name: "hero", title: "Hero" },
                { name: "about", title: "About" },
                { name: "pricing", title: "Pricing" },
                { name: "faq", title: "FAQ" },
                { name: "visit", title: "Visit" },
                { name: "footer", title: "Footer" },
              ],
              fields: [
                defineField({
                  name: "header",
                  title: "Header",
                  type: "object",
                  group: "header",
                  fields: [
                    titleListField("items", "Navigation items", SANITY_ALLOWLIST.header.itemTitle),
                    labelListField("links", "Navigation links", SANITY_ALLOWLIST.header.linkLabel),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.header.ctaLabel),
                  ],
                }),
                defineField({
                  name: "hero",
                  title: "Hero",
                  type: "object",
                  group: "hero",
                  fields: [
                    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.hero.eyebrow),
                    stringField("headline", "Headline", SANITY_ALLOWLIST.hero.headline),
                    textField("supportLine", "Support line", SANITY_ALLOWLIST.hero.supportLine),
                    labelListField("links", "Links", SANITY_ALLOWLIST.hero.linkLabel),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.hero.ctaLabel),
                    ...mediaFields("hero"),
                  ],
                }),
                defineField({
                  name: "aboutIntroduction",
                  title: "Introduction",
                  type: "object",
                  group: "about",
                  fields: [
                    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutIntroduction.eyebrow),
                    stringField(
                      "headline",
                      "Headline",
                      SANITY_ALLOWLIST.aboutIntroduction.headline,
                    ),
                    textField("body", "Body", SANITY_ALLOWLIST.aboutIntroduction.body),
                    ...mediaFields("aboutIntroduction"),
                  ],
                }),
                defineField({
                  name: "aboutClasses",
                  title: "Classes",
                  type: "object",
                  group: "about",
                  fields: [
                    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutClasses.eyebrow),
                    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutClasses.headline),
                    textField("body", "Body", SANITY_ALLOWLIST.aboutClasses.body),
                    paragraphListField(
                      "paragraphs",
                      "Paragraphs",
                      SANITY_ALLOWLIST.aboutClasses.paragraph,
                    ),
                    ...mediaFields("aboutClasses"),
                  ],
                }),
                defineField({
                  name: "aboutFirstVisit",
                  title: "First visit",
                  type: "object",
                  group: "about",
                  fields: [
                    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutFirstVisit.eyebrow),
                    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutFirstVisit.headline),
                    textField("body", "Body", SANITY_ALLOWLIST.aboutFirstVisit.body),
                    detailListField(
                      "items",
                      "Steps",
                      SANITY_ALLOWLIST.aboutFirstVisit.itemTitle,
                      SANITY_ALLOWLIST.aboutFirstVisit.itemBody,
                    ),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.aboutFirstVisit.ctaLabel),
                  ],
                }),
                defineField({
                  name: "aboutInstructors",
                  title: "Instructors",
                  type: "object",
                  group: "about",
                  fields: [
                    stringField("headline", "Headline", SANITY_ALLOWLIST.aboutInstructors.headline),
                    textField("body", "Body", SANITY_ALLOWLIST.aboutInstructors.body),
                    paragraphListField(
                      "paragraphs",
                      "Paragraphs",
                      SANITY_ALLOWLIST.aboutInstructors.paragraph,
                    ),
                    ...mediaFields("aboutInstructors"),
                  ],
                }),
                defineField({
                  name: "aboutTestimonials",
                  title: "Testimonials",
                  type: "object",
                  group: "about",
                  fields: [
                    stringField(
                      "headline",
                      "Headline",
                      SANITY_ALLOWLIST.aboutTestimonials.headline,
                    ),
                    textField("body", "Body", SANITY_ALLOWLIST.aboutTestimonials.body),
                    testimonialListField(
                      "testimonials",
                      "Testimonials",
                      SANITY_ALLOWLIST.aboutTestimonials.quote,
                      SANITY_ALLOWLIST.aboutTestimonials.name,
                    ),
                    labelField(
                      "cta",
                      "Call to action",
                      SANITY_ALLOWLIST.aboutTestimonials.ctaLabel,
                    ),
                  ],
                }),
                defineField({
                  name: "pricing",
                  title: "Pricing",
                  type: "object",
                  group: "pricing",
                  fields: [
                    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.pricing.eyebrow),
                    stringField("headline", "Headline", SANITY_ALLOWLIST.pricing.headline),
                    textField("body", "Body", SANITY_ALLOWLIST.pricing.body),
                    paragraphListField(
                      "paragraphs",
                      "Paragraphs",
                      SANITY_ALLOWLIST.pricing.paragraph,
                    ),
                    textField("trialNote", "Trial note", SANITY_ALLOWLIST.pricing.trialNote),
                    labelListField("links", "Links", SANITY_ALLOWLIST.pricing.linkLabel),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.pricing.ctaLabel),
                  ],
                }),
                defineField({
                  name: "faq",
                  title: "FAQ",
                  type: "object",
                  group: "faq",
                  fields: [
                    stringField("headline", "Headline", SANITY_ALLOWLIST.faq.headline),
                    textField("body", "Body", SANITY_ALLOWLIST.faq.body),
                    paragraphListField("paragraphs", "Paragraphs", SANITY_ALLOWLIST.faq.paragraph),
                    faqListField(
                      "faq",
                      "Questions",
                      SANITY_ALLOWLIST.faq.question,
                      SANITY_ALLOWLIST.faq.answer,
                    ),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.faq.ctaLabel),
                  ],
                }),
                defineField({
                  name: "visitDetails",
                  title: "Visit details",
                  type: "object",
                  group: "visit",
                  fields: [
                    stringField("headline", "Headline", SANITY_ALLOWLIST.visitDetails.headline),
                    textField("body", "Body", SANITY_ALLOWLIST.visitDetails.body),
                    detailListField(
                      "items",
                      "Details",
                      SANITY_ALLOWLIST.visitDetails.itemTitle,
                      SANITY_ALLOWLIST.visitDetails.itemBody,
                    ),
                    labelListField("links", "Links", SANITY_ALLOWLIST.visitDetails.linkLabel),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.visitDetails.ctaLabel),
                  ],
                }),
                defineField({
                  name: "footer",
                  title: "Footer",
                  type: "object",
                  group: "footer",
                  fields: [
                    stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.footer.eyebrow),
                    textField("body", "Body", SANITY_ALLOWLIST.footer.body),
                    paragraphListField(
                      "paragraphs",
                      "Paragraphs",
                      SANITY_ALLOWLIST.footer.paragraph,
                    ),
                    titleListField("items", "Items", SANITY_ALLOWLIST.footer.itemTitle),
                    labelListField("links", "Links", SANITY_ALLOWLIST.footer.linkLabel),
                    labelField("cta", "Call to action", SANITY_ALLOWLIST.footer.ctaLabel),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  ],
});

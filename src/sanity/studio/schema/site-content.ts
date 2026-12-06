import { defineField, defineType } from "sanity";
import { getMediaSlot } from "../../../images/registry";
import { SANITY_ALLOWLIST } from "../../allowlist";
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

function media(name: string, title: string, slotId: string) {
  const slot = getMediaSlot(slotId);
  return mediaField(name, title, slot?.alt ?? "", slot?.decorative === true);
}

export const siteContent = defineType({
  name: "siteContent",
  title: "Site content",
  type: "document",
  initialValue: siteContentValue(),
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
                media("poster", "Poster", "hero.poster"),
                media("still", "Still", "hero.still"),
              ],
            }),
            defineField({
              name: "aboutIntroduction",
              title: "Introduction",
              type: "object",
              group: "about",
              fields: [
                stringField("eyebrow", "Eyebrow", SANITY_ALLOWLIST.aboutIntroduction.eyebrow),
                stringField("headline", "Headline", SANITY_ALLOWLIST.aboutIntroduction.headline),
                textField("body", "Body", SANITY_ALLOWLIST.aboutIntroduction.body),
                media("studio", "Studio image", "aboutIntroduction.studio"),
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
                media("smallGroup", "Small group", "aboutClasses.smallGroup"),
                media("private", "Private session", "aboutClasses.private"),
                media("trial", "Trial class", "aboutClasses.trial"),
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
                media("founder", "Founder portrait", "aboutInstructors.founder"),
                media("senior", "Senior instructor portrait", "aboutInstructors.senior"),
              ],
            }),
            defineField({
              name: "aboutTestimonials",
              title: "Testimonials",
              type: "object",
              group: "about",
              fields: [
                stringField("headline", "Headline", SANITY_ALLOWLIST.aboutTestimonials.headline),
                textField("body", "Body", SANITY_ALLOWLIST.aboutTestimonials.body),
                testimonialListField(
                  "testimonials",
                  "Testimonials",
                  SANITY_ALLOWLIST.aboutTestimonials.quote,
                  SANITY_ALLOWLIST.aboutTestimonials.name,
                ),
                labelField("cta", "Call to action", SANITY_ALLOWLIST.aboutTestimonials.ctaLabel),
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
                paragraphListField("paragraphs", "Paragraphs", SANITY_ALLOWLIST.pricing.paragraph),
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
                paragraphListField("paragraphs", "Paragraphs", SANITY_ALLOWLIST.footer.paragraph),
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
});

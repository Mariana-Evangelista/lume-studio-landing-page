import { defineArrayMember, defineField } from "sanity";
import { isValidHref } from "../../href";
import { SANITY_ALLOWLIST } from "../../allowlist";
import { ALT_MAX_LENGTH, type MediaKind } from "../../../images/registry";
import {
  AMOUNT_MESSAGE,
  CONTACT_LABEL_MESSAGES,
  PERIOD_MESSAGE,
  TEXT_HTML_MESSAGE,
  isAmount,
  isPeriod,
  isValidContactLabel,
  type ContactKind,
} from "../../formats";
import { mediaAltIssue } from "./media-alt";

function noHtmlIssue(value: unknown): true | string {
  return typeof value === "string" && /[<>]/.test(value) ? TEXT_HTML_MESSAGE : true;
}

function exactCount(value: unknown, count: number, noun: string): true | string {
  return Array.isArray(value) && value.length === count ? true : `Use exactly ${count} ${noun}.`;
}

function hrefField(title = "Redirect link") {
  return defineField({
    name: "href",
    title,
    type: "string",
    description: "Where the button sends visitors. The label stays fixed in code.",
    validation: (rule) =>
      rule
        .required()
        .custom((value) =>
          typeof value !== "string" || !isValidHref(value)
            ? "Use an https, http, mailto, tel, /path or #anchor destination."
            : true,
        ),
  });
}

export function ctaField() {
  return defineField({
    name: "cta",
    title: "CTA destination",
    type: "object",
    validation: (rule) => rule.required(),
    fields: [hrefField()],
    preview: {
      select: { title: "href" },
    },
  });
}

export function ctaListField(name: string, title: string, count: number) {
  return defineField({
    name,
    title,
    type: "array",
    description:
      "One destination per plan, in order: Free Intro Trial, Small Group 1x, Small Group 2x, Private Session.",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value, context) => {
          const plans = (context.document as { plans?: unknown } | undefined)?.plans;
          const expected = Array.isArray(plans) ? plans.length : count;
          return Array.isArray(value) && value.length === expected
            ? true
            : `Use exactly one destination per pricing plan (${expected}).`;
        }),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [hrefField()],
        preview: {
          select: { title: "href" },
        },
      }),
    ],
  });
}

export function contactField(name: string, title: string, kind: ContactKind) {
  return defineField({
    name,
    title,
    type: "object",
    validation: (rule) => rule.required(),
    fields: [
      defineField({
        name: "label",
        title: "Value",
        type: "string",
        validation: (rule) =>
          rule
            .required()
            .max(SANITY_ALLOWLIST.contactLabel)
            .custom((value) =>
              typeof value !== "string" || isValidContactLabel(kind, value)
                ? true
                : CONTACT_LABEL_MESSAGES[kind],
            ),
      }),
      hrefField("Link"),
    ],
    preview: {
      select: { title: "label", subtitle: "href" },
    },
  });
}

export function mediaField(
  name: string,
  title: string,
  alt: string,
  decorative = false,
  kind: MediaKind = "image",
  slotId = "",
) {
  const assetField =
    kind === "video"
      ? defineField({
          name: "file",
          title: "Video",
          type: "file",
          options: { accept: "video/mp4" },
          validation: (rule) => rule.required(),
        })
      : defineField({
          name: "image",
          title: "Image",
          type: "image",
          options: { hotspot: true },
          validation: (rule) => rule.required(),
        });

  return defineField({
    name,
    title,
    type: "object",
    fields: [
      assetField,
      defineField({
        name: "alt",
        title: "Alt text",
        type: "text",
        rows: 2,
        initialValue: alt,
        validation: (rule) => {
          const base = decorative ? rule.max(0) : rule.required().min(1).max(ALT_MAX_LENGTH);

          return base
            .custom((value, context) => {
              if (decorative || kind !== "image" || !slotId) return true;
              const issue = mediaAltIssue(
                context.parent as
                  { image?: { asset?: { _ref?: unknown } }; alt?: unknown } | undefined,
                slotId,
              );
              return issue ?? true;
            })
            .custom((value) =>
              typeof value === "string" && /[<>]/.test(value)
                ? "Alt text must not contain HTML."
                : true,
            );
        },
      }),
    ],
    preview: {
      select: { title: "alt", media: kind === "video" ? "file" : "image" },
    },
  });
}

export function stringField(name: string, title: string, maxLength: number, required = true) {
  return defineField({
    name,
    title,
    type: "string",
    validation: (rule) => {
      const base = required ? rule.required().min(1).max(maxLength) : rule.max(maxLength);
      return base.custom((value) => noHtmlIssue(value));
    },
  });
}

export function textField(name: string, title: string, maxLength: number, required = true) {
  return defineField({
    name,
    title,
    type: "text",
    rows: 4,
    validation: (rule) => {
      const base = required ? rule.required().min(1).max(maxLength) : rule.max(maxLength);
      return base.custom((value) => noHtmlIssue(value));
    },
  });
}

export function paragraphListField(name: string, title: string, maxLength: number, count: number) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "paragraphs")),
    of: [
      defineArrayMember({
        type: "text",
        name: `${name}Entry`,
        rows: 3,
        validation: (rule) =>
          rule
            .required()
            .min(1)
            .max(maxLength)
            .custom((value) => noHtmlIssue(value)),
      }),
    ],
  });
}

export function classFormatListField(
  name: string,
  title: string,
  titleMaxLength: number,
  descriptionMaxLength: number,
  count: number,
) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "class formats")),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [
          stringField("title", "Title", titleMaxLength),
          textField("description", "Description", descriptionMaxLength),
        ],
        preview: {
          select: { title: "title", subtitle: "description" },
        },
      }),
    ],
  });
}

export function instructorListField(
  name: string,
  title: string,
  nameMaxLength: number,
  roleMaxLength: number,
  descriptionMaxLength: number,
  count: number,
) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "instructors")),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [
          stringField("name", "Name", nameMaxLength),
          stringField("role", "Role", roleMaxLength),
          textField("description", "Description", descriptionMaxLength),
        ],
        preview: {
          select: { title: "name", subtitle: "role" },
        },
      }),
    ],
  });
}

export function pricingPlanListField(
  name: string,
  title: string,
  maxLengths: {
    name: number;
    description: number;
    detail: number;
    amount: number;
    period: number;
  },
  count: number,
) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "pricing plans")),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [
          stringField("name", "Name", maxLengths.name),
          textField("description", "Description", maxLengths.description),
          stringField("detail", "Detail", maxLengths.detail, false),
          defineField({
            name: "amount",
            title: "Amount",
            type: "string",
            validation: (rule) =>
              rule
                .required()
                .max(maxLengths.amount)
                .custom((value) =>
                  typeof value !== "string" || isAmount(value) ? true : AMOUNT_MESSAGE,
                ),
          }),
          defineField({
            name: "period",
            title: "Period",
            type: "string",
            validation: (rule) =>
              rule
                .required()
                .max(maxLengths.period)
                .custom((value) =>
                  typeof value !== "string" || isPeriod(value) ? true : PERIOD_MESSAGE,
                ),
          }),
        ],
        preview: {
          select: { title: "name", subtitle: "amount" },
        },
      }),
    ],
  });
}

export function detailListField(
  name: string,
  title: string,
  titleMaxLength: number,
  bodyMaxLength: number,
  count: number,
) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "items")),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [
          stringField("title", "Title", titleMaxLength),
          textField("body", "Body", bodyMaxLength),
        ],
        preview: {
          select: { title: "title", subtitle: "body" },
        },
      }),
    ],
  });
}

export function testimonialListField(
  name: string,
  title: string,
  quoteMaxLength: number,
  nameMaxLength: number,
  count: number,
) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "testimonials")),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [
          textField("quote", "Quote", quoteMaxLength),
          stringField("name", "Name", nameMaxLength),
        ],
        preview: {
          select: { title: "name", subtitle: "quote" },
        },
      }),
    ],
  });
}

export function faqListField(
  name: string,
  title: string,
  questionMaxLength: number,
  answerMaxLength: number,
  count: number,
) {
  return defineField({
    name,
    title,
    type: "array",
    validation: (rule) =>
      rule
        .min(count)
        .max(count)
        .custom((value) => exactCount(value, count, "questions")),
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [
          stringField("question", "Question", questionMaxLength),
          textField("answer", "Answer", answerMaxLength),
        ],
        preview: {
          select: { title: "question", subtitle: "answer" },
        },
      }),
    ],
  });
}

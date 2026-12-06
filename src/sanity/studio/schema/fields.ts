import { defineArrayMember, defineField } from "sanity";
import { ALT_MAX_LENGTH, type MediaKind } from "../../../images/registry";

export function mediaField(
  name: string,
  title: string,
  alt: string,
  decorative = false,
  kind: MediaKind = "image",
) {
  const assetField =
    kind === "video"
      ? defineField({
          name: "file",
          title: "Video",
          type: "file",
          options: { accept: "video/mp4" },
        })
      : defineField({
          name: "image",
          title: "Image",
          type: "image",
          options: { hotspot: true },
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
        validation: (rule) =>
          decorative
            ? rule.max(0)
            : rule
                .required()
                .min(1)
                .max(ALT_MAX_LENGTH)
                .custom((value) =>
                  typeof value === "string" && /[<>]/.test(value)
                    ? "Alt text must not contain HTML."
                    : true,
                ),
      }),
    ],
    preview: {
      select: { title: "alt", media: kind === "video" ? "file" : "image" },
    },
  });
}

export function stringField(name: string, title: string, maxLength: number) {
  return defineField({
    name,
    title,
    type: "string",
    validation: (rule) => rule.max(maxLength),
  });
}

export function textField(name: string, title: string, maxLength: number) {
  return defineField({
    name,
    title,
    type: "text",
    rows: 4,
    validation: (rule) => rule.max(maxLength),
  });
}

export function labelField(name: string, title: string, maxLength: number) {
  return defineField({
    name,
    title,
    type: "object",
    fields: [stringField("label", "Label", maxLength)],
    preview: {
      select: { title: "label" },
    },
  });
}

export function labelListField(name: string, title: string, maxLength: number) {
  return defineField({
    name,
    title,
    type: "array",
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [stringField("label", "Label", maxLength)],
        preview: {
          select: { title: "label" },
        },
      }),
    ],
  });
}

export function paragraphListField(name: string, title: string, maxLength: number) {
  return defineField({
    name,
    title,
    type: "array",
    of: [
      defineArrayMember({
        type: "text",
        name: `${name}Entry`,
        rows: 3,
        validation: (rule) => rule.max(maxLength),
      }),
    ],
  });
}

export function titleListField(name: string, title: string, maxLength: number) {
  return defineField({
    name,
    title,
    type: "array",
    of: [
      defineArrayMember({
        type: "object",
        name: `${name}Entry`,
        fields: [stringField("title", "Title", maxLength)],
        preview: {
          select: { title: "title" },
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
) {
  return defineField({
    name,
    title,
    type: "array",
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
) {
  return defineField({
    name,
    title,
    type: "array",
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
) {
  return defineField({
    name,
    title,
    type: "array",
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

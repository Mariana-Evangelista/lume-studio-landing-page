import { defineField, defineType, type FieldDefinition } from "sanity";
import { siteContent } from "./site-content";

type RawField = {
  readonly name?: string;
  readonly fields?: readonly RawField[];
  readonly group?: unknown;
};

type SchemaLike = {
  readonly fields?: readonly RawField[];
};

function sectionFields(): FieldDefinition[] {
  const pages = (siteContent as unknown as SchemaLike).fields?.find(
    (field) => field.name === "pages",
  );
  const index = pages?.fields?.find((field) => field.name === "index");
  const sections = index?.fields?.find((field) => field.name === "sections");

  return (sections?.fields ?? []).map((field) => {
    const rest = Object.fromEntries(
      Object.entries(field).filter(([key]) => key !== "group"),
    ) as RawField;
    return {
      ...rest,
      hidden: ({ document }: { document?: { sectionId?: string } }) =>
        document?.sectionId !== field.name,
    } as unknown as FieldDefinition;
  });
}

export const sectionContent = defineType({
  name: "sectionContent",
  title: "Section content",
  type: "document",
  fields: [
    defineField({
      name: "pageId",
      title: "Page",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "sectionId",
      title: "Section",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "content",
      title: "Content",
      type: "object",
      fields: sectionFields(),
    }),
  ],
  preview: {
    select: { title: "sectionId", subtitle: "pageId" },
  },
});

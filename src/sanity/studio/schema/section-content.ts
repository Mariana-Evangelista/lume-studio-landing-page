import { defineType } from "sanity";
import { sectionTypeName } from "../../sections";
import { studioPages } from "../section-manifest";
import { sectionValue } from "../seed-value";
import { sectionFields } from "./section-fields";

export const sectionContentTypes = studioPages.flatMap((page) =>
  page.sections.map((section) =>
    defineType({
      name: sectionTypeName(page.id, section.id),
      title: section.title,
      type: "document",
      initialValue: sectionValue(section.id),
      fields: sectionFields(section.id),
      preview: {
        prepare: () => ({ title: section.title, subtitle: page.title }),
      },
    }),
  ),
);

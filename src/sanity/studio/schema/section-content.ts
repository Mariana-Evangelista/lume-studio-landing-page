import { defineType } from "sanity";
import { sectionTypeName } from "../../sections";
import { studioPages } from "../section-manifest";
import { sectionValue } from "../seed-value";
import { mediaAltIssues } from "./media-alt";
import { sectionFields } from "./section-fields";

export const sectionContentTypes = studioPages.flatMap((page) =>
  page.sections.map((section) =>
    defineType({
      name: sectionTypeName(page.id, section.id),
      title: section.title,
      type: "document",
      initialValue: sectionValue(section.id),
      fields: sectionFields(section.id),
      validation: (rule) =>
        rule.custom((document) => {
          if (!document || typeof document !== "object") return true;
          const issues = mediaAltIssues(document as Record<string, unknown>, section.id);
          return issues.length > 0 ? issues.join(" ") : true;
        }),
      preview: {
        prepare: () => ({ title: section.title, subtitle: page.title }),
      },
    }),
  ),
);

import { z } from "zod";
import { PageSchema } from "./page";
import { ContentSectionSchema } from "./section";

export const ContentSchema = z.object({
  sections: z.array(ContentSectionSchema).default([]),
  pages: z.array(PageSchema).default([]),
}).refine(
  (value) => value.sections.length > 0 || value.pages.length > 0,
  {
    message: "content must define at least one section or page",
    path: ["sections"],
  },
);

export type Content = z.infer<typeof ContentSchema>;
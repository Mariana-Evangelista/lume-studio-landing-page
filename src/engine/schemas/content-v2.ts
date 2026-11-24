import { z } from "zod";
import { PageV2Schema } from "./page-v2";
import { ContentSectionV2Schema } from "./section-v2";

export const ContentV2Schema = z
  .object({
    sections: z.array(ContentSectionV2Schema).default([]),
    pages: z.array(PageV2Schema).default([]),
  })
  .refine((value) => value.sections.length > 0 || value.pages.length > 0, {
    message: "content must define at least one section or page",
    path: ["sections"],
  });

export type ContentV2 = z.infer<typeof ContentV2Schema>;

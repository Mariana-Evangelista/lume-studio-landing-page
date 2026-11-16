import { z } from "zod";
import { ContentSectionSchema } from "./section";

export const PageSeoSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  keywords: z.array(z.string()).optional(),
  canonical: z.url().optional(),
  robots: z.string().optional(),
});

export const PageSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "page.id must contain only lowercase letters, numbers, and hyphens"),
  path: z.string().regex(/^\//, "page.path must start with '/'"),
  name: z.string().min(1),
  type: z.enum(["landing", "institutional", "content"]).default("institutional"),
  sections: z.array(ContentSectionSchema).min(1, "each page must have at least one section"),
  seo: PageSeoSchema.optional(),
});

export type PageSeo = z.infer<typeof PageSeoSchema>;
export type Page = z.infer<typeof PageSchema>;
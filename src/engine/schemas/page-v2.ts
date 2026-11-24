import { z } from "zod";
import { ContentSectionV2Schema } from "./section-v2";

export const PageSeoV2Schema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  keywords: z.array(z.string()).optional(),
  canonical: z.url().optional(),
  robots: z.string().optional(),
});

export const PageV2Schema = z.object({
  id: z
    .string()
    .regex(
      /^[a-z0-9-]+$/,
      "page.id must contain only lowercase letters, numbers, and hyphens",
    ),
  path: z.string().regex(/^\//, "page.path must start with '/'"),
  name: z.string().min(1),
  type: z.enum(["landing", "institutional", "content"]).default("institutional"),
  /** Prototype source path relative to designReference.root/artefacts. */
  source: z.string().min(1).optional(),
  sections: z
    .array(ContentSectionV2Schema)
    .min(1, "each page must have at least one section"),
  seo: PageSeoV2Schema.optional(),
});

export type PageSeoV2 = z.infer<typeof PageSeoV2Schema>;
export type PageV2 = z.infer<typeof PageV2Schema>;

import { z } from "zod";

export const SeoSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  canonical: z.url().optional(),
  keywords: z.array(z.string()).default([]),
  ogImage: z.string().optional(),
  structuredData: z.array(z.record(z.string(), z.unknown())).default([]),
  robots: z.string().default("index,follow"),
});

export type Seo = z.infer<typeof SeoSchema>;
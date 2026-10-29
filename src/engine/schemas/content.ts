import { z } from "zod";

export const ContentSectionSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  order: z.number().int().nonnegative(),
  copy: z.record(z.string(), z.unknown()),
  responsive: z.record(z.string(), z.unknown()).default({}),
  boundingBox: z.object({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }).optional(),
});

export const ContentSchema = z.object({
  sections: z.array(ContentSectionSchema).min(1, "content.sections must have at least one section"),
});

export type ContentSection = z.infer<typeof ContentSectionSchema>;
export type Content = z.infer<typeof ContentSchema>;
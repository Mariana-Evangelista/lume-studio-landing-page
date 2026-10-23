import { z } from "zod";

export const VisualReferenceSchema = z.object({
  imagePath: z.string().min(1, "visualReference.imagePath is required"),
  viewport: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  notes: z.array(z.string()).default([]),
});

export type VisualReference = z.infer<typeof VisualReferenceSchema>;
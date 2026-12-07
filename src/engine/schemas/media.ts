import { z } from "zod";

/**
 * Declares one media asset for the PageSpec. `editable` is only meaningful
 * when Sanity is enabled: editable assets are committed under
 * `src/assets/sanity/defaults`, while non-editable assets stay with the
 * section as code assets.
 */
export const MediaAssetSchema = z.object({
  id: z.string().min(1),
  pageId: z.string().min(1),
  sectionId: z.string().min(1),
  field: z.string().min(1),
  kind: z.enum(["image", "video"]).default("image"),
  editable: z.boolean().default(true),
  decorative: z.boolean().default(false),
  source: z.string().min(1),
  prototype: z.string().min(1).optional(),
  alt: z.string().default(""),
  displayWidth: z.number().int().positive(),
  displayHeight: z.number().int().positive(),
});

export const MediaSchema = z.array(MediaAssetSchema).default([]);

export type MediaAsset = z.infer<typeof MediaAssetSchema>;

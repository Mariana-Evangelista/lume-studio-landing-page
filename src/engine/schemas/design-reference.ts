import { z } from "zod";

export const ViewportSizeSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const NamedViewportSchema = ViewportSizeSchema.extend({
  name: z.string().min(1),
  deviceScaleFactor: z.number().positive().default(1),
  isMobile: z.boolean().default(false),
});

export const FontSourceSchema = z.enum(["local", "remote", "system"]);

export const FontAssetSchema = z.object({
  family: z.string().min(1),
  source: FontSourceSchema.default("system"),
  files: z.array(z.string().min(1)).default([]),
  weights: z.array(z.string().min(1)).default([]),
  styles: z.array(z.string().min(1)).default([]),
  unicodeRanges: z.array(z.string()).default([]),
  display: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
});

const PrototypeDesignReferenceSchema = z.object({
  type: z.literal("prototype"),
  root: z.string().min(1).default("prototype"),
  entry: z.string().min(1).default("index.html"),
  report: z.string().min(1).default("design-report.json"),
  copy: z.string().min(1).default("copy.json"),
  screenshots: z.string().min(1).default("screenshots"),
  viewports: z.array(NamedViewportSchema).min(1).optional(),
  fonts: z.array(FontAssetSchema).default([]),
});

const ImageDesignReferenceSchema = z.object({
  type: z.literal("image"),
  imagePath: z.string().min(1),
  viewport: ViewportSizeSchema,
  notes: z.array(z.string()).default([]),
});

export const DesignReferenceSchema = z.discriminatedUnion("type", [
  PrototypeDesignReferenceSchema,
  ImageDesignReferenceSchema,
]);

export type ViewportSize = z.infer<typeof ViewportSizeSchema>;
export type NamedViewport = z.infer<typeof NamedViewportSchema>;
export type DesignReference = z.infer<typeof DesignReferenceSchema>;
export type FontSource = z.infer<typeof FontSourceSchema>;
export type FontAsset = z.infer<typeof FontAssetSchema>;

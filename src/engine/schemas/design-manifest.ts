import { z } from "zod";
import { FontAssetSchema, NamedViewportSchema } from "./design-reference";

export const ManifestBoundingBoxSchema = z.object({
  x: z.number().nonnegative(),
  y: z.number().nonnegative(),
  width: z.number().positive(),
  height: z.number().positive(),
});

export const ManifestAnimationSchema = z.object({
  name: z.string().min(1),
  target: z.string().min(1),
  kind: z.enum(["keyframes", "reveal", "drift", "transition"]).optional(),
  trigger: z.enum(["load", "visible", "scroll", "hover"]).optional(),
  selector: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
  delayMs: z.number().nonnegative().optional(),
  staggerMs: z.number().nonnegative().optional(),
  easing: z.string().optional(),
  initial: z.record(z.string(), z.unknown()).optional(),
  final: z.record(z.string(), z.unknown()).optional(),
  reducedMotion: z.boolean().optional(),
  keyframes: z.array(z.record(z.string(), z.unknown())).default([]),
  description: z.string().optional(),
});

export const ManifestInteractionSchema = z.object({
  trigger: z.string().min(1),
  target: z.string().min(1),
  action: z.string().min(1),
  expectedResult: z.string().min(1),
  accessibilityAssertion: z.string().optional(),
});

export const ManifestTextSchema = z.object({
  text: z.string().min(1),
  tag: z.string().min(1),
  role: z.enum(["heading", "body", "link", "button", "label", "other"]).default("other"),
  truncated: z.boolean().default(false),
  allowedTruncation: z.boolean().default(false),
  assignedFrom: z.enum(["section", "geometry", "page"]).default("section"),
});

export const ManifestCtaSchema = z.object({
  text: z.string().min(1),
  href: z.string().default(""),
  kind: z.enum(["link", "button"]).default("link"),
});

export const ManifestSectionSchema = z.object({
  id: z.string().min(1),
  selector: z.string().min(1),
  boundingBoxes: z.record(z.string(), ManifestBoundingBoxSchema).default({}),
  tokens: z.record(z.string(), z.string()).default({}),
  aria: z.record(z.string(), z.unknown()).default({}),
  animations: z.array(ManifestAnimationSchema).default([]),
  interactions: z.array(ManifestInteractionSchema).default([]),
  ctas: z.array(ManifestCtaSchema).default([]),
  screenshots: z.record(z.string(), z.string()).default({}),
  copyKeys: z.array(z.string().min(1)).default([]),
  texts: z.record(z.string(), z.array(ManifestTextSchema)).default({}),
});

export const DesignManifestSchema = z.object({
  version: z.literal(1).default(1),
  generatedAt: z.string().min(1),
  prototypeHash: z.string().min(1),
  viewports: z.array(NamedViewportSchema).min(1),
  sections: z.array(ManifestSectionSchema).min(1),
  globalTokens: z.record(z.string(), z.string()).default({}),
  fonts: z.array(FontAssetSchema).default([]),
  notes: z.array(z.string()).default([]),
  pageTexts: z.record(z.string(), z.array(ManifestTextSchema)).default({}),
});

export type ManifestBoundingBox = z.infer<typeof ManifestBoundingBoxSchema>;
export type ManifestAnimation = z.infer<typeof ManifestAnimationSchema>;
export type ManifestInteraction = z.infer<typeof ManifestInteractionSchema>;
export type ManifestCta = z.infer<typeof ManifestCtaSchema>;
export type ManifestText = z.infer<typeof ManifestTextSchema>;
export type ManifestSection = z.infer<typeof ManifestSectionSchema>;
export type DesignManifest = z.infer<typeof DesignManifestSchema>;

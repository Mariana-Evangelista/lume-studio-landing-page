import { z } from "zod";

export const BrandSchema = z.object({
  tokens: z.object({
    colors: z.record(z.string(), z.string()),
    typography: z.record(z.string(), z.string()),
    radii: z.record(z.string(), z.string()).default({}),
    spacing: z.record(z.string(), z.string()).default({}),
    shadows: z.record(z.string(), z.string()).default({}),
  }),
  fonts: z.array(z.string()).default([]),
});

export type Brand = z.infer<typeof BrandSchema>;
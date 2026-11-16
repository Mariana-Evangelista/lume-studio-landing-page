import { z } from "zod";

export const AssetSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  type: z.enum(["image", "icon", "video", "font", "document"]),
  alt: z.string().optional(),
  usage: z.string().min(1),
  license: z.string().optional(),
});

export type Asset = z.infer<typeof AssetSchema>;
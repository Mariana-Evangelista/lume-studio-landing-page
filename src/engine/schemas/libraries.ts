import { z } from "zod";

export const LibrariesSchema = z.object({
  allowed: z.array(z.string()).min(1, "libraries.allowed must contain at least one library"),
  forbidden: z.array(z.string()).default([]),
});

export type Libraries = z.infer<typeof LibrariesSchema>;
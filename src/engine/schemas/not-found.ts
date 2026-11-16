import { z } from "zod";

const NotFoundCopySchema = z.record(
  z.string(),
  z.record(z.string(), z.string()),
);

export const NotFoundSchema = z.object({
  copy: NotFoundCopySchema,
});

export type NotFound = z.infer<typeof NotFoundSchema>;
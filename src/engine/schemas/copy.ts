import { z } from "zod";

export type CopyValue =
  | string
  | number
  | boolean
  | null
  | CopyValue[]
  | { [key: string]: CopyValue };

export const CopyValueSchema: z.ZodType<CopyValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(CopyValueSchema),
    z.record(z.string(), CopyValueSchema),
  ]),
);

export const CopyFileSchema = z
  .record(z.string(), CopyValueSchema)
  .refine((value) => Object.keys(value).length > 0, {
    message: "copy.json must not be empty",
  });

export type CopyFile = z.infer<typeof CopyFileSchema>;

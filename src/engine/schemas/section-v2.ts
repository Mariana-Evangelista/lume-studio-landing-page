import { z } from "zod";

export const ContentSectionV2Schema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  order: z.number().int().nonnegative(),
  copyKey: z.string().min(1).optional(),
  source: z.string().min(1).optional(),
  responsive: z.record(z.string(), z.unknown()).default({}),
  /** Legacy v1 copy. v2 prototype mode reads copy from prototype/copy.json. */
  copy: z.record(z.string(), z.unknown()).optional(),
  /** Legacy image mode only. v2 prototype mode derives boxes from the manifest. */
  boundingBox: z
    .object({
      x: z.number().int().nonnegative(),
      y: z.number().int().nonnegative(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .optional(),
});

export type ContentSectionV2 = z.infer<typeof ContentSectionV2Schema>;

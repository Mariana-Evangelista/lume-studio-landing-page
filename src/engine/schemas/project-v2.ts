import { z } from "zod";
import { LocaleSchema } from "./locale";

const ProjectV2BaseSchema = z.object({
  id: z
    .string()
    .regex(
      /^[a-z0-9-]+$/,
      "project.id must contain only lowercase letters, numbers, and hyphens",
    ),
  name: z.string().min(1),
  siteType: z.enum(["landing", "institutional"]).default("landing"),
  baseUrl: z.url().optional(),
  defaultLocale: LocaleSchema,
  locales: z.array(LocaleSchema).default([]),
});

export const ProjectV2Schema = ProjectV2BaseSchema.superRefine((value, ctx) => {
  if (value.locales.length === 0) {
    return;
  }

  if (!value.locales.includes(value.defaultLocale)) {
    ctx.addIssue({
      code: "custom",
      path: ["locales"],
      message: "project.locales must include project.defaultLocale.",
    });
  }

  if (new Set(value.locales).size !== value.locales.length) {
    ctx.addIssue({
      code: "custom",
      path: ["locales"],
      message: "project.locales must not contain duplicates.",
    });
  }
}).transform((value) => ({
  ...value,
  locales: value.locales.length > 0 ? value.locales : [value.defaultLocale],
}));

export type ProjectV2 = z.infer<typeof ProjectV2Schema>;

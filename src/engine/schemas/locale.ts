import { z } from "zod";

export const LocaleSchema = z
  .string()
  .regex(
    /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/,
    "locale must be lowercase BCP 47, for example \"en\" or \"pt-br\"",
  );

export type Locale = z.infer<typeof LocaleSchema>;

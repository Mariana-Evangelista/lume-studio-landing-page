import { z } from "zod";

export const SkillRefSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  purpose: z.string().min(1),
  required: z.boolean().default(true),
});

export type SkillRef = z.infer<typeof SkillRefSchema>;
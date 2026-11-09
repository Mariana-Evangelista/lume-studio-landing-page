import { z } from "zod";

export const ProjectSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "project.id must contain only lowercase letters, numbers, and hyphens"),
  name: z.string().min(1),
  language: z.string().default("pt-BR"),
  baseUrl: z.url().optional(),
  siteType: z.enum(["landing", "institutional"]).default("landing"),
});

export type Project = z.infer<typeof ProjectSchema>;
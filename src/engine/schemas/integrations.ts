import { z } from "zod";

export const SanityIntegrationSchema = z.object({
  projectId: z.string().min(1).optional(),
  dataset: z.string().min(1).optional(),
  apiVersion: z.string().min(1).default("2026-01-01"),
  studioUrl: z.url().optional(),
  readTokenEnv: z.string().min(1).default("SANITY_READ_TOKEN"),
  writeTokenEnv: z.string().min(1).default("SANITY_WRITE_TOKEN"),
  previewSecretEnv: z.string().min(1).default("SANITY_PREVIEW_SECRET"),
});

export const IntegrationsSchema = z.object({
  sanity: SanityIntegrationSchema.optional(),
}).default({});

export type SanityIntegration = z.infer<typeof SanityIntegrationSchema>;
export type Integrations = z.infer<typeof IntegrationsSchema>;
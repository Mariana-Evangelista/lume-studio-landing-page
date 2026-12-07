import { z } from "zod";

/**
 * Draft preview is always on-demand inside a Sanity integration.
 * `on-demand` renders drafts on the deployment host declared by
 * `deployment.adapter`; `build` produces a separate preview build for static
 * hosting. Both keep the public site prerendered. `off` is kept only to read
 * legacy specs and is rejected by validation.
 */
export const SanityPreviewSchema = z
  .object({
    mode: z.enum(["off", "on-demand", "build"]).default("on-demand"),
    route: z
      .string()
      .min(1)
      .refine((route) => route !== "/" && route.startsWith("/"), {
        message: 'preview.route must be an absolute path other than "/".',
      })
      .default("/preview"),
    origin: z.url().optional(),
  })
  .default({ mode: "on-demand", route: "/preview" });

export const SanityPublishSchema = z
  .object({
    mode: z.enum(["manual", "auto"]).default("manual"),
    relayRoute: z
      .string()
      .min(1)
      .refine((route) => route.startsWith("/"), {
        message: "publish.relayRoute must be an absolute path.",
      })
      .default("/api/sanity/publish"),
    statusDocument: z.string().min(1).default("deploymentStatus"),
    dev: z
      .object({
        mode: z.enum(["test"]).default("test"),
        runner: z.enum(["local", "dispatch"]).default("local"),
      })
      .default({ mode: "test", runner: "local" }),
  })
  .default({
    mode: "manual",
    relayRoute: "/api/sanity/publish",
    statusDocument: "deploymentStatus",
    dev: { mode: "test", runner: "local" },
  });

export const SanityIntegrationSchema = z.object({
  projectId: z.string().min(1).optional(),
  dataset: z.string().min(1).optional(),
  apiVersion: z.string().min(1).default("2026-01-01"),
  studioUrl: z.url().optional(),
  readTokenEnv: z.string().min(1).default("SANITY_READ_TOKEN"),
  writeTokenEnv: z.string().min(1).default("SANITY_WRITE_TOKEN"),
  /** Single-owner fallback only. Prefer the short-lived preview secret. */
  previewSecretEnv: z.string().min(1).default("SANITY_PREVIEW_SECRET"),
  /** Where the public build reads copy from. `published` opts into CMS-driven static builds. */
  publicContent: z.enum(["code", "published"]).default("code"),
  /** Content Releases and scheduling. Off by default because the plan may not include them. */
  releases: z.boolean().default(false),
  /** Editorial publish: manual promotion or an automated relay + deploy. */
  publish: SanityPublishSchema,
  /** Dataset per environment. `production` is required to enable published content. */
  datasets: z
    .object({
      development: z.string().min(1),
      production: z.string().min(1),
    })
    .optional(),
  /** Media overrides. Videos are opt-in per project; SVG stays code-only. */
  media: z
    .object({
      video: z.boolean().default(false),
    })
    .default({ video: false }),
  preview: SanityPreviewSchema,
});

export const IntegrationsSchema = z
  .object({
    sanity: SanityIntegrationSchema.optional(),
  })
  .default({});

export type SanityPreview = z.infer<typeof SanityPreviewSchema>;
export type SanityIntegration = z.infer<typeof SanityIntegrationSchema>;
export type Integrations = z.infer<typeof IntegrationsSchema>;

import { z } from "zod";
import { AcceptanceSchema } from "./acceptance";
import { BehaviorSchema } from "./behaviors";
import { ContentV2Schema } from "./content-v2";
import { DeploymentSchema } from "./deployment";
import { DesignReferenceSchema } from "./design-reference";
import { IntegrationsSchema } from "./integrations";
import { LibrariesSchema } from "./libraries";
import { MediaSchema } from "./media";
import { NotFoundSchema } from "./not-found";
import { ProjectV2Schema } from "./project-v2";
import { SeoSchema } from "./seo";

export const PageSpecV2Schema = z
  .object({
    schemaVersion: z.literal(2).default(2),
    project: ProjectV2Schema,
    designReference: DesignReferenceSchema,
    content: ContentV2Schema,
    media: MediaSchema,
    behaviors: z.array(BehaviorSchema).default([]),
    rules: z.array(z.string().min(1)).default([]),
    libraries: LibrariesSchema,
    seo: SeoSchema,
    notFound: NotFoundSchema.optional(),
    integrations: IntegrationsSchema,
    deployment: DeploymentSchema,
    acceptance: AcceptanceSchema,
    /** v1-only data preserved by the normalizer during migration. */
    legacy: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((value, ctx) => {
    const preview = value.integrations.sanity?.preview;
    if (!preview || preview.mode === "off") return;

    if (preview.mode === "on-demand" && !value.deployment.adapter) {
      ctx.addIssue({
        code: "custom",
        path: ["deployment", "adapter"],
        message:
          'deployment.adapter is required when preview mode is "on-demand": it identifies the deployment host.',
      });
    }

    if (preview.mode === "build" && value.deployment.adapter) {
      ctx.addIssue({
        code: "custom",
        path: ["integrations", "sanity", "preview", "mode"],
        message:
          'preview mode "build" is for static hosts and must not declare deployment.adapter.',
      });
    }

    if (preview.mode === "build" && !preview.origin) {
      ctx.addIssue({
        code: "custom",
        path: ["integrations", "sanity", "preview", "origin"],
        message: 'preview.origin is required when preview mode is "build".',
      });
    }

    if (
      preview.mode === "build" &&
      preview.origin &&
      value.project.baseUrl &&
      preview.origin.replace(/\/$/, "") === value.project.baseUrl.replace(/\/$/, "")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["integrations", "sanity", "preview", "origin"],
        message:
          "preview.origin must differ from project.baseUrl so drafts never reach production.",
      });
    }

    if (value.deployment.prerender.includes(preview.route)) {
      ctx.addIssue({
        code: "custom",
        path: ["deployment", "prerender"],
        message: `The preview route "${preview.route}" must never be prerendered.`,
      });
    }
  });

export type PageSpecV2 = z.infer<typeof PageSpecV2Schema>;

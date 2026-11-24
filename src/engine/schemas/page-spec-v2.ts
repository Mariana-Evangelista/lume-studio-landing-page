import { z } from "zod";
import { AcceptanceSchema } from "./acceptance";
import { BehaviorSchema } from "./behaviors";
import { ContentV2Schema } from "./content-v2";
import { DeploymentSchema } from "./deployment";
import { DesignReferenceSchema } from "./design-reference";
import { IntegrationsSchema } from "./integrations";
import { LibrariesSchema } from "./libraries";
import { NotFoundSchema } from "./not-found";
import { ProjectV2Schema } from "./project-v2";
import { SeoSchema } from "./seo";

export const PageSpecV2Schema = z.object({
  schemaVersion: z.literal(2).default(2),
  project: ProjectV2Schema,
  designReference: DesignReferenceSchema,
  content: ContentV2Schema,
  behaviors: z.array(BehaviorSchema).default([]),
  libraries: LibrariesSchema,
  seo: SeoSchema,
  notFound: NotFoundSchema.optional(),
  integrations: IntegrationsSchema,
  deployment: DeploymentSchema,
  acceptance: AcceptanceSchema,
  /** v1-only data preserved by the normalizer during migration. */
  legacy: z.record(z.string(), z.unknown()).optional(),
});

export type PageSpecV2 = z.infer<typeof PageSpecV2Schema>;

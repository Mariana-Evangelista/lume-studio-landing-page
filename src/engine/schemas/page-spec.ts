import { z } from "zod";
import { ProjectSchema } from "./project";
import { VisualReferenceSchema } from "./visual-reference";
import { BrandSchema } from "./brand";
import { ContentSchema } from "./content";
import { AssetSchema } from "./assets";
import { LibrariesSchema } from "./libraries";
import { SkillRefSchema } from "./skills";
import { SeoSchema } from "./seo";
import { AcceptanceSchema } from "./acceptance";
import { BehaviorSchema } from "./behaviors";
import { NotFoundSchema } from "./not-found";
import { IntegrationsSchema } from "./integrations";

export const PageSpecSchema = z.object({
  project: ProjectSchema,
  visualReference: VisualReferenceSchema,
  brand: BrandSchema,
  content: ContentSchema,
  behaviors: z.array(BehaviorSchema).default([]),
  assets: z.array(AssetSchema).default([]),
  libraries: LibrariesSchema,
  skills: z.array(SkillRefSchema).default([]),
  seo: SeoSchema,
  notFound: NotFoundSchema.optional(),
  integrations: IntegrationsSchema,
  acceptance: AcceptanceSchema,
});

export type PageSpec = z.infer<typeof PageSpecSchema>;
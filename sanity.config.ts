import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";

import { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } from "./src/sanity/config";
import { SECTION_TYPES } from "./src/sanity/sections";
import { importSiteCopyAction } from "./src/sanity/studio/import-site-copy-action";
import { publishTestAction } from "./src/sanity/studio/publish-test-action";
import { schemaTypes } from "./src/sanity/studio/schema";
import { structure } from "./src/sanity/studio/structure";

export default defineConfig({
  name: "lume-studio",
  title: "Lume Studio - Pilates",
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  plugins: [
    structureTool({ structure }),
    presentationTool({
      previewUrl: {
        previewMode: { enable: "/preview/enable" },
      },
    }),
  ],
  schema: {
    types: schemaTypes,
  },
  document: {
    actions: (previous, context) =>
      SECTION_TYPES.includes(context.schemaType)
        ? [importSiteCopyAction, publishTestAction, ...previous]
        : previous,
  },
});

import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";

import { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } from "./src/sanity/config";
import { SECTION_TYPES } from "./src/sanity/sections";
import { devPublishAction } from "./src/sanity/studio/dev-publish-action";
import { importSiteCopyAction } from "./src/sanity/studio/import-site-copy-action";
import { schemaTypes } from "./src/sanity/studio/schema";
import { structure } from "./src/sanity/studio/structure";

function isLocalStudio(): boolean {
  return (
    typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname)
  );
}

export default defineConfig({
  name: "lume-studio",
  title: "Lume Studio - Pilates",
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  releases: { enabled: false },
  scheduledDrafts: { enabled: false },
  scheduledPublishing: { enabled: false },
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
    actions: (previous, context) => {
      if (!SECTION_TYPES.includes(context.schemaType)) return previous;

      const actions = isLocalStudio()
        ? previous.map((action) => (action.action === "publish" ? devPublishAction : action))
        : previous;

      return [importSiteCopyAction, ...actions];
    },
  },
});

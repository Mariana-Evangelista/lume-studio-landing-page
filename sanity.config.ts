import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";

import {
  SANITY_API_VERSION,
  SANITY_DATASET,
  SANITY_DOCUMENT_TYPE,
  SANITY_PROJECT_ID,
} from "./src/sanity/config";
import { importSiteCopyAction } from "./src/sanity/studio/import-site-copy-action";
import { publishTestAction } from "./src/sanity/studio/publish-test-action";
import { schemaTypes } from "./src/sanity/studio/schema";

export default defineConfig({
  name: "lume-studio",
  title: "Lume Studio - Pilates",
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  plugins: [
    structureTool({
      structure: (S) =>
        S.list()
          .title("Content")
          .items([
            S.listItem()
              .title("Site content")
              .id(SANITY_DOCUMENT_TYPE)
              .child(
                S.document().schemaType(SANITY_DOCUMENT_TYPE).documentId(SANITY_DOCUMENT_TYPE),
              ),
            S.listItem()
              .title("Deployment status")
              .id("deploymentStatus")
              .child(S.document().schemaType("deploymentStatus").documentId("deploymentStatus")),
          ]),
    }),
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
      context.schemaType === SANITY_DOCUMENT_TYPE
        ? [importSiteCopyAction, publishTestAction, ...previous]
        : previous,
  },
});

import { SyncIcon } from "@sanity/icons/Sync";
import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";

import { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } from "./src/sanity/config";
import { sectionTypeName, SECTION_TYPES } from "./src/sanity/sections";
import { devPublishAction } from "./src/sanity/studio/dev-publish-action";
import { productionPublishAction } from "./src/sanity/studio/production-publish-action";
import { isBlockedDocumentAction } from "./src/sanity/studio/document-actions";
import { importSiteCopyAction } from "./src/sanity/studio/import-site-copy-action";
import { PublishStatusTool } from "./src/sanity/studio/publish-status-tool";
import { schemaTypes } from "./src/sanity/studio/schema";
import { studioPages } from "./src/sanity/studio/section-manifest";
import { structure } from "./src/sanity/studio/structure";

function isLocalStudio(): boolean {
  return (
    typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname)
  );
}

const singletons = [
  ...studioPages.flatMap((page) =>
    page.sections.map((section) => ({
      documentId: `${page.id}.${section.id}`,
      schemaType: sectionTypeName(page.id, section.id),
    })),
  ),
  { documentId: "deploymentStatus", schemaType: "deploymentStatus" },
];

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
  tools: (previous) => [
    ...previous,
    {
      name: "publish-status",
      title: "Publish status",
      icon: SyncIcon,
      component: PublishStatusTool,
    },
  ],
  schema: {
    types: schemaTypes,
  },
  document: {
    comments: { enabled: false },
    singletons,
    newDocumentOptions: () => [],
    actions: (previous, context) => {
      const allowed = previous.filter((action) => !isBlockedDocumentAction(action.action));
      if (!SECTION_TYPES.includes(context.schemaType)) return allowed;

      const actions = allowed.map((action) => {
        if (action.action !== "publish") return action;
        return isLocalStudio() ? devPublishAction : productionPublishAction;
      });

      return [importSiteCopyAction, ...actions];
    },
  },
});

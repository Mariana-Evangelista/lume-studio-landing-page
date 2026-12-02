import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";

import { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } from "./src/sanity/config";
import { schemaTypes } from "./src/sanity/studio/schema";

export default defineConfig({
  name: "lume-studio",
  title: "Lume Studio - Pilates",
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  plugins: [structureTool()],
  schema: {
    types: schemaTypes,
  },
});

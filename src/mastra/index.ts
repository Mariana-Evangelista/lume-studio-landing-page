import "dotenv/config";
import { Mastra } from "@mastra/core";
import { LibSQLStore } from "@mastra/libsql";
import { landingPageWorkflow } from "./workflows/landing-page-workflow.ts";
import { createPullRequestTool } from "./tools/create-pull-request.ts";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

mkdirSync(join(process.cwd(), "data"), { recursive: true });

export const mastra = new Mastra({
  storage: new LibSQLStore({
    id: "mastra",
    url: "file:./data/mastra.db",
  }),
  workflows: {
    "landing-page-workflow": landingPageWorkflow,
  },
  tools: {
    "create-pull-request": createPullRequestTool,
  },
});
import "dotenv/config";
import { Mastra } from "@mastra/core";
import { LibSQLStore } from "@mastra/libsql";
import { websitesWorkflow } from "./workflows/websites-workflow.ts";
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
    "websites-workflow": websitesWorkflow,
  },
  tools: {
    "create-pull-request": createPullRequestTool,
  },
});
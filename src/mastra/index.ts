import "dotenv/config";
import { Mastra } from "@mastra/core";

import { landingPageWorkflow } from "./workflows/landing-page-workflow.ts";
import { createPullRequestTool } from "./tools/create-pull-request.ts";

export const mastra = new Mastra({
  workflows: {
    "landing-page-workflow": landingPageWorkflow,
  },
  tools: {
    "create-pull-request": createPullRequestTool,
  },
});
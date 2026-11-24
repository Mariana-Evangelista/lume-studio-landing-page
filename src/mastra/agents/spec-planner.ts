import type { AcpAgent } from "@mastra/acp";
import { z } from "zod";
import { createWorkflowAgent } from "../acp/agent";

export const specTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  pageId: z.string().optional().describe("The ID of the page from content.pages this task belongs to. Use 'global' for site-wide tasks. Omit for single-page landing pages."),
  sectionId: z.string().optional().describe("The ID of the section from the PageSpec this task belongs to. Use 'global' for tasks that apply to the whole page (e.g., theme setup)."),
  files: z.array(z.string()),
  acceptance: z.array(z.string()),
});

export const specTasksResponseSchema = z.object({
  tasks: z.array(specTaskSchema),
});

export type SpecTask = z.infer<typeof specTaskSchema>;

export function createSpecPlanner(): AcpAgent {
  return createWorkflowAgent({ agentId: "spec-planner", cwd: process.cwd() });
}

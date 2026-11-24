import type { AcpAgent } from "@mastra/acp";
import { createWorkflowAgent } from "../acp/agent";

export function createAstroBuilder(worktreePath: string): AcpAgent {
  return createWorkflowAgent({ agentId: "astro-builder", cwd: worktreePath });
}

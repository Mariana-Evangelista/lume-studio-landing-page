import { createWorkflowAgent, selectAgentMode } from "../../src/mastra/acp/agent";

const agentId = process.argv[2] ?? "spec-planner";
const agent = createWorkflowAgent({ agentId, cwd: process.cwd() });

try {
  await selectAgentMode(agent, agentId);
  console.warn(`ACP mode selected: ${agentId} (session ${agent.connection.sessionId ?? "unknown"})`);
} catch (error) {
  console.error("ACP mode selection failed:", error);
  process.exitCode = 1;
} finally {
  agent.connection.disconnect();
}

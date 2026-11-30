import "dotenv/config";
import { createWorkflowAgent } from "../../src/mastra/acp/agent";

const agent = createWorkflowAgent({ agentId: "smoke", cwd: process.cwd() });

try {
  const res = await agent.generate("Say 'ok' and nothing else.");
  console.warn("Resposta:", res.text);
} finally {
  agent.connection.disconnect();
}

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWorkflowAgent, selectAgentMode } from "../../src/mastra/acp/agent";
import type { PageSpecGenerationRequest } from "./run";

export const PAGE_SPEC_AGENT_ID = "page-spec-generator";

export type PageSpecGeneratorAgent = {
  request: PageSpecGenerationRequest;
  close: () => void;
};

export async function createPageSpecGeneratorAgent(
  cwd = process.cwd(),
): Promise<PageSpecGeneratorAgent> {
  const configPath = join(cwd, ".opencode", "opencode.json");
  const previousConfig = existsSync(configPath) ? readFileSync(configPath, "utf8") : undefined;
  const agent = createWorkflowAgent({ agentId: PAGE_SPEC_AGENT_ID, cwd });

  const restoreConfig = (): void => {
    if (previousConfig !== undefined) {
      writeFileSync(configPath, previousConfig, "utf8");
    }
  };

  try {
    await selectAgentMode(agent, PAGE_SPEC_AGENT_ID);
  } catch (error) {
    agent.connection.disconnect();
    restoreConfig();
    throw error;
  }

  return {
    request: async (prompt) => {
      const response = await agent.generate(prompt);
      return response.text;
    },
    close: () => {
      agent.connection.disconnect();
      restoreConfig();
    },
  };
}

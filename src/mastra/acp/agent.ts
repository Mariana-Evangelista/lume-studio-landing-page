import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { RequestPermissionRequest, RequestPermissionResponse } from "@agentclientprotocol/sdk";
import { AcpAgent } from "@mastra/acp";

export type WorkflowAgentOptions = {
  agentId: string;
  cwd: string;
};

export type AcpLaunch = {
  command: string;
  args: string[];
};

export function resolveAcpLaunch(platform: NodeJS.Platform = process.platform): AcpLaunch {
  if (platform === "win32") {
    return { command: "cmd.exe", args: ["/c", "opencode", "acp"] };
  }

  return { command: "opencode", args: ["acp"] };
}

type InnerConnection = {
  setSessionMode?: (request: { sessionId: string; modeId: string }) => Promise<unknown>;
};

export const rejectAskPermission = async (
  request: RequestPermissionRequest,
): Promise<RequestPermissionResponse> => {
  const reject =
    request.options.find((option) => option.kind === "reject_once") ??
    request.options.find((option) => option.kind === "reject_always");

  if (!reject) {
    return { outcome: { outcome: "cancelled" } };
  }

  return { outcome: { outcome: "selected", optionId: reject.optionId } };
};

export function ensureDefaultAgent(cwd: string, agentId: string): void {
  const path = join(cwd, ".opencode", "opencode.json");
  let config: Record<string, unknown> = {};

  if (existsSync(path)) {
    try {
      config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    } catch {
      config = {};
    }
  }

  config.default_agent = agentId;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export function createWorkflowAgent(options: WorkflowAgentOptions): AcpAgent {
  ensureDefaultAgent(options.cwd, options.agentId);
  const launch = resolveAcpLaunch();

  return new AcpAgent({
    id: options.agentId,
    name: options.agentId,
    description: `Workflow agent for ${options.agentId}`,
    command: launch.command,
    args: launch.args,
    cwd: options.cwd,
    persistSession: true,
    onPermissionRequest: rejectAskPermission,
  });
}

export async function selectAgentMode(agent: AcpAgent, agentId: string): Promise<void> {
  await agent.connection.getAvailableModels();

  const sessionId = agent.connection.sessionId;
  if (!sessionId) {
    throw new Error("ACP session was not created.");
  }

  const connection = agent.connection as unknown as { connection?: InnerConnection };
  const inner = connection.connection;

  if (!inner?.setSessionMode) {
    throw new Error("ACP server does not expose session/set_mode.");
  }

  await inner.setSessionMode({ sessionId, modeId: agentId });
}

export class WorkflowAgentPool {
  private readonly agents = new Map<string, AcpAgent>();

  get(key: string, options: WorkflowAgentOptions): AcpAgent {
    const existing = this.agents.get(key);
    if (existing) {
      return existing;
    }

    const agent = createWorkflowAgent(options);
    this.agents.set(key, agent);
    return agent;
  }

  async dispose(key: string): Promise<void> {
    const agent = this.agents.get(key);
    if (!agent) {
      return;
    }

    this.agents.delete(key);
    agent.connection.disconnect();
  }

  async disposeAll(): Promise<void> {
    for (const key of [...this.agents.keys()]) {
      await this.dispose(key);
    }
  }
}

import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import {
  createWorkflowAgent,
  ensureDefaultAgent,
  rejectAskPermission,
  resolveAcpLaunch,
  WorkflowAgentPool,
} from "../../../../src/mastra/acp/agent";

function permissionRequest(
  options: Array<{
    kind: "allow_once" | "allow_always" | "reject_once" | "reject_always";
    optionId: string;
  }>,
): RequestPermissionRequest {
  return {
    options: options.map((option) => ({ ...option, name: option.kind })),
    sessionId: "session",
    toolCall: { toolCallId: "tool" },
  } as RequestPermissionRequest;
}

describe("ACP workflow agent", () => {
  it("uses the platform ACP launch command", () => {
    expect(resolveAcpLaunch("win32")).toEqual({
      command: "cmd.exe",
      args: ["/c", "opencode", "acp"],
    });
    expect(resolveAcpLaunch("linux")).toEqual({
      command: "opencode",
      args: ["acp"],
    });
  });

  it("selects reject_once before reject_always", async () => {
    const response = await rejectAskPermission(
      permissionRequest([
        { kind: "allow_once", optionId: "allow" },
        { kind: "reject_always", optionId: "never" },
        { kind: "reject_once", optionId: "no" },
      ]),
    );

    expect(response).toEqual({ outcome: { outcome: "selected", optionId: "no" } });
  });

  it("falls back to reject_always", async () => {
    const response = await rejectAskPermission(
      permissionRequest([
        { kind: "allow_always", optionId: "allow" },
        { kind: "reject_always", optionId: "never" },
      ]),
    );

    expect(response).toEqual({ outcome: { outcome: "selected", optionId: "never" } });
  });

  it("cancels when no rejection option exists", async () => {
    const response = await rejectAskPermission(
      permissionRequest([{ kind: "allow_once", optionId: "allow" }]),
    );

    expect(response).toEqual({ outcome: { outcome: "cancelled" } });
  });

  it("writes and preserves default_agent in the workspace config", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "acp-agent-"));
    try {
      await mkdir(join(cwd, ".opencode"), { recursive: true });
      await writeFile(join(cwd, ".opencode", "opencode.json"), JSON.stringify({ theme: "dark" }));

      ensureDefaultAgent(cwd, "astro-builder");

      const config = JSON.parse(await readFile(join(cwd, ".opencode", "opencode.json"), "utf8"));
      expect(config.default_agent).toBe("astro-builder");
      expect(config.theme).toBe("dark");
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });

  it("creates a persistent agent with the rejection callback", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "acp-create-"));
    try {
      const agent = createWorkflowAgent({ agentId: "astro-builder", cwd });
      const launch = resolveAcpLaunch();

      expect(agent.id).toBe("astro-builder");
      expect(agent.connection.options.command).toBe(launch.command);
      expect(agent.connection.options.args).toEqual(launch.args);
      expect(agent.connection.options.persistSession).toBe(true);
      expect(agent.connection.options.onPermissionRequest).toBe(rejectAskPermission);
      expect(agent.connection.options.cwd).toBe(cwd);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });

  it("reuses and disposes pooled agents", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "acp-pool-"));
    try {
      const pool = new WorkflowAgentPool();
      const first = pool.get("run:task:agent", { agentId: "astro-builder", cwd });
      const second = pool.get("run:task:agent", { agentId: "astro-builder", cwd });

      expect(second).toBe(first);
      await pool.dispose("run:task:agent");
      expect(pool.get("run:task:agent", { agentId: "astro-builder", cwd })).not.toBe(first);
      await pool.disposeAll();
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
});

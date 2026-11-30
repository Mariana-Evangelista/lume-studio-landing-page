import { describe, expect, it } from "vitest";
import {
  AgentStartupError,
  isRetryableAgentStartupError,
  runAgentStartupWithRetry,
} from "../../../../src/mastra/acp/startup";
import { toGateError } from "../../../../src/mastra/workflows/steps/gate-utils";

describe("agent startup retry", () => {
  it("retries a transient failure with a fresh connection", async () => {
    let acquired = 0;
    const released: number[] = [];

    const result = await runAgentStartupWithRetry({
      agentId: "architecture-reviewer",
      attempts: 2,
      timeoutMs: 1000,
      retryDelayMs: 0,
      acquire: () => ({ id: ++acquired }),
      release: (value) => {
        released.push(value.id);
      },
      prepare: async (value) => {
        if (value.id === 1) {
          throw new Error("Internal service failure");
        }
      },
    });

    expect(result.value.id).toBe(2);
    expect(result.attempts).toBe(2);
    expect(released).toEqual([1]);
  });

  it("reports exhausted transient failures with diagnostics", async () => {
    const failure = runAgentStartupWithRetry({
      agentId: "architecture-reviewer",
      attempts: 2,
      timeoutMs: 1000,
      retryDelayMs: 0,
      acquire: () => ({}),
      release: () => undefined,
      prepare: async () => {
        throw new Error("Internal service failure\n\nACP agent stderr:\nmcp connection lost");
      },
    });

    await expect(failure).rejects.toMatchObject({
      name: "AgentStartupError",
      attempts: 2,
      retryable: true,
    });

    const error = (await failure.catch((value: unknown) => value)) as AgentStartupError;
    expect(error.diagnostics.cause).toContain("Internal service failure");
    expect(error.diagnostics.stderr).toContain("mcp connection lost");
    expect(error.message).toContain("No task work was started");
  });

  it("does not retry a permanent startup error", async () => {
    let acquired = 0;

    const failure = runAgentStartupWithRetry({
      agentId: "architecture-reviewer",
      attempts: 3,
      timeoutMs: 1000,
      retryDelayMs: 0,
      acquire: () => ({ id: ++acquired }),
      release: () => undefined,
      prepare: async () => {
        throw new Error("ACP server does not expose session/set_mode.");
      },
    });

    await expect(failure).rejects.toMatchObject({
      name: "AgentStartupError",
      attempts: 1,
      retryable: false,
    });
    expect(acquired).toBe(1);
  });

  it("times out a hung startup and marks it retryable", async () => {
    const failure = runAgentStartupWithRetry({
      agentId: "architecture-reviewer",
      attempts: 1,
      timeoutMs: 10,
      retryDelayMs: 0,
      acquire: () => ({}),
      release: () => undefined,
      prepare: () => new Promise<void>(() => undefined),
    });

    await expect(failure).rejects.toMatchObject({
      name: "AgentStartupError",
      retryable: true,
    });

    const error = (await failure.catch((value: unknown) => value)) as AgentStartupError;
    expect(error.diagnostics.timedOut).toBe(true);
    expect(error.message).toContain("timed out");
  });

  it("classifies transient ACP errors", () => {
    expect(isRetryableAgentStartupError(new Error("Internal service failure"))).toBe(true);
    expect(isRetryableAgentStartupError(new Error("getaddrinfo ENOTFOUND mcp.context7.com"))).toBe(
      true,
    );
    expect(isRetryableAgentStartupError(new Error("ACP agent process exited"))).toBe(true);
  });

  it("does not classify configuration errors as transient", () => {
    expect(
      isRetryableAgentStartupError(new Error("ACP server does not expose session/set_mode.")),
    ).toBe(false);
    expect(
      isRetryableAgentStartupError(
        new Error("'opencode' is not recognized as an internal or external command"),
      ),
    ).toBe(false);
  });

  it("persists startup diagnostics in the gate error", () => {
    const error = new AgentStartupError({
      agentId: "architecture-reviewer",
      attempts: 2,
      timeoutMs: 1000,
      retryable: true,
      failures: [
        {
          attempt: 1,
          attempts: 2,
          timeoutMs: 1000,
          error: new Error("Internal service failure"),
        },
      ],
    });

    const gateError = toGateError({
      gate: "agent-startup",
      command: "selectAgentMode",
      error,
      attempt: 1,
      source: "engine",
    });

    expect(gateError.diagnostics?.attempts).toBe(1);
    expect(gateError.diagnostics?.retryable).toBe(true);
    expect(gateError.diagnostics?.agentId).toBe("architecture-reviewer");
  });
});

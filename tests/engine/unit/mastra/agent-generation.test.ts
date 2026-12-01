import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AGENT_GENERATION_TIMEOUT_MS,
  AgentGenerationTimeoutError,
  agentGenerationTimeoutMs,
  runAgentGenerationWithTimeout,
} from "../../../../src/mastra/acp/generation";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("agent generation timeout", () => {
  it("aborts and reports a retryable timeout when generation hangs", async () => {
    let receivedSignal: AbortSignal | undefined;
    const failure = runAgentGenerationWithTimeout(
      (signal) => {
        receivedSignal = signal;
        return new Promise<string>(() => undefined);
      },
      { agentId: "astro-builder", timeoutMs: 10 },
    );

    await expect(failure).rejects.toMatchObject({
      name: "AgentGenerationTimeoutError",
      timeoutMs: 10,
      retryable: true,
    });

    const error = (await failure.catch((value: unknown) => value)) as AgentGenerationTimeoutError;
    expect(receivedSignal?.aborted).toBe(true);
    expect(error.diagnostics).toMatchObject({
      agentId: "astro-builder",
      timeoutMs: 10,
      timedOut: true,
      retryable: true,
      rpcMethod: "session/prompt",
    });
    expect(error.message).toContain("was cancelled");
  });

  it("returns work that finishes before the timeout", async () => {
    const result = await runAgentGenerationWithTimeout(async () => "done", {
      agentId: "astro-builder",
      timeoutMs: 1000,
    });

    expect(result).toBe("done");
  });

  it("reads the timeout from the environment and enforces the minimum", () => {
    vi.stubEnv("WORKFLOW_AGENT_GENERATION_TIMEOUT_MS", "120000");
    expect(agentGenerationTimeoutMs()).toBe(120_000);

    vi.stubEnv("WORKFLOW_AGENT_GENERATION_TIMEOUT_MS", "1000");
    expect(agentGenerationTimeoutMs()).toBe(AGENT_GENERATION_TIMEOUT_MS);
  });
});

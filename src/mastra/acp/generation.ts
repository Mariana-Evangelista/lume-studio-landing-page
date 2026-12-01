import type { GateErrorDiagnostics } from "../../engine/schemas";

export const AGENT_GENERATION_TIMEOUT_MS = 60 * 60 * 1000;
export const AGENT_GENERATION_MIN_TIMEOUT_MS = 60_000;

export class AgentGenerationTimeoutError extends Error {
  readonly timedOut = true;
  readonly retryable = true;
  readonly timeoutMs: number;
  readonly diagnostics: GateErrorDiagnostics;

  constructor(input: { agentId: string; timeoutMs: number }) {
    super(
      `Agent ${input.agentId} generation timed out after ${input.timeoutMs} ms and was cancelled. The worktree and previous changes are preserved.`,
    );
    this.name = "AgentGenerationTimeoutError";
    this.timeoutMs = input.timeoutMs;
    this.diagnostics = {
      agentId: input.agentId,
      timeoutMs: input.timeoutMs,
      timedOut: true,
      retryable: true,
      rpcMethod: "session/prompt",
    };
  }
}

export function agentGenerationTimeoutMs(): number {
  const configured = Number(process.env.WORKFLOW_AGENT_GENERATION_TIMEOUT_MS);
  return Number.isFinite(configured) && configured >= AGENT_GENERATION_MIN_TIMEOUT_MS
    ? configured
    : AGENT_GENERATION_TIMEOUT_MS;
}

export async function runAgentGenerationWithTimeout<T>(
  work: (signal: AbortSignal) => Promise<T>,
  input: { agentId: string; timeoutMs?: number },
): Promise<T> {
  const timeoutMs = Math.max(1, input.timeoutMs ?? agentGenerationTimeoutMs());
  const timeoutError = new AgentGenerationTimeoutError({
    agentId: input.agentId,
    timeoutMs,
  });
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const task = work(controller.signal);
  task.catch(() => undefined);

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort(timeoutError);
      reject(timeoutError);
    }, timeoutMs);
  });

  return Promise.race([task, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

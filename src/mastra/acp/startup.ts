import type { GateErrorDiagnostics } from "../../engine/schemas";

const TRANSIENT_STARTUP_PATTERN =
  /Internal service failure|-32603|ACP agent process exited|ACP session was not created|session\/new|initialize|socket hang up|ECONNRESET|ECONNREFUSED|EPIPE|ETIMEDOUT|EAI_AGAIN|ENOTFOUND/i;

const PERMANENT_STARTUP_PATTERN =
  /does not expose session\/set_mode|Model .* is not available|not recognized as an internal|ENOENT|Cannot find package|Permission denied|EACCES|EPERM|authentication failed|unauthorized/i;

export const AGENT_STARTUP_ATTEMPTS = 3;
export const AGENT_STARTUP_TIMEOUT_MS = 120_000;
export const AGENT_STARTUP_RETRY_DELAY_MS = 2_000;

export type AgentStartupFailure = {
  attempt: number;
  attempts: number;
  timeoutMs: number;
  error: unknown;
};

export class AgentStartupTimeoutError extends Error {
  readonly timedOut = true;

  constructor(timeoutMs: number) {
    super(`Agent startup timed out after ${timeoutMs} ms.`);
    this.name = "AgentStartupTimeoutError";
  }
}

export class AgentStartupError extends Error {
  readonly attempts: number;
  readonly timeoutMs: number;
  readonly retryable: boolean;
  readonly diagnostics: GateErrorDiagnostics;
  readonly stderr?: string;

  constructor(input: {
    agentId: string;
    attempts: number;
    timeoutMs: number;
    failures: AgentStartupFailure[];
    retryable: boolean;
  }) {
    const lastError = input.failures.at(-1)?.error;
    const lastMessage = errorMessage(lastError);
    const lastStack = errorStack(lastError);
    const lastCode = errorCode(lastError);
    const stderr = acpStderr(lastError);
    const timedOut = input.failures.some(
      (failure) => failure.error instanceof AgentStartupTimeoutError,
    );
    const attempts = Math.max(1, input.failures.length || input.attempts);

    super(
      [
        `Agent ${input.agentId} startup failed after ${attempts} attempt(s) with a ${input.timeoutMs} ms timeout.`,
        "No task work was started in this attempt; the worktree and previous changes are preserved.",
        `Last error: ${lastMessage}`,
        lastStack ? `Stack:\n${lastStack}` : "",
        stderr ? `ACP agent stderr:\n${stderr}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      { cause: lastError },
    );

    this.name = "AgentStartupError";
    this.attempts = attempts;
    this.timeoutMs = input.timeoutMs;
    this.retryable = input.retryable;
    this.stderr = stderr;
    this.diagnostics = {
      attempts,
      timeoutMs: input.timeoutMs,
      agentId: input.agentId,
      timedOut,
      retryable: input.retryable,
      code: lastCode,
      cause: lastMessage,
      stack: lastStack,
      stderr,
      rpcMethod: "ACP initialize/session/new",
    };
  }
}

export type AgentStartupOptions<T> = {
  acquire: () => T;
  release: (value: T) => void | Promise<void>;
  prepare: (value: T) => Promise<void>;
  agentId: string;
  attempts?: number;
  timeoutMs?: number;
  retryDelayMs?: number;
  onRetry?: (failure: AgentStartupFailure) => void;
};

export async function runAgentStartupWithRetry<T>(
  options: AgentStartupOptions<T>,
): Promise<{ value: T; attempts: number }> {
  const attempts = Math.max(1, options.attempts ?? AGENT_STARTUP_ATTEMPTS);
  const timeoutMs = Math.max(1, options.timeoutMs ?? agentStartupTimeoutMs());
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? AGENT_STARTUP_RETRY_DELAY_MS);
  const failures: AgentStartupFailure[] = [];
  let retryable = false;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const value = options.acquire();

    try {
      await withStartupTimeout(options.prepare(value), timeoutMs);
      return { value, attempts: attempt };
    } catch (error) {
      const failure = { attempt, attempts, timeoutMs, error };
      failures.push(failure);
      retryable = isRetryableAgentStartupError(error);
      await Promise.resolve(options.release(value)).catch(() => undefined);

      if (!retryable || attempt >= attempts) {
        break;
      }

      options.onRetry?.(failure);
      await wait(retryDelayMs * attempt);
    }
  }

  throw new AgentStartupError({
    agentId: options.agentId,
    attempts,
    timeoutMs,
    failures,
    retryable,
  });
}

export function isRetryableAgentStartupError(error: unknown): boolean {
  if (error instanceof AgentStartupTimeoutError) return true;

  const message = errorMessage(error);
  if (PERMANENT_STARTUP_PATTERN.test(message)) return false;
  return TRANSIENT_STARTUP_PATTERN.test(message);
}

export function agentStartupTimeoutMs(): number {
  const configured = Number(process.env.WORKFLOW_AGENT_STARTUP_TIMEOUT_MS);
  return Number.isFinite(configured) && configured >= 10_000
    ? configured
    : AGENT_STARTUP_TIMEOUT_MS;
}

function withStartupTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  work.catch(() => undefined);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AgentStartupTimeoutError(timeoutMs)), timeoutMs);
  });

  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  if (error === undefined || error === null) return "Unknown startup error.";

  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function errorStack(error: unknown): string | undefined {
  return error instanceof Error ? error.stack : undefined;
}

function errorCode(error: unknown): string | number | undefined {
  const value = error as { code?: unknown; status?: unknown; data?: { code?: unknown } };
  const code = value?.code ?? value?.data?.code ?? value?.status;
  return typeof code === "string" || typeof code === "number" ? code : undefined;
}

function acpStderr(error: unknown): string | undefined {
  const value = error as { stderr?: unknown };
  if (typeof value?.stderr === "string" && value.stderr.trim()) {
    return value.stderr.trim();
  }

  const marker = "ACP agent stderr:";
  const message = errorMessage(error);
  const index = message.indexOf(marker);
  if (index < 0) return undefined;

  const stderr = message.slice(index + marker.length).trim();
  return stderr || undefined;
}

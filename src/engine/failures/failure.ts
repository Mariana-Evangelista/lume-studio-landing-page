import { z } from "zod";

export const FailureSourceSchema = z.enum(["code", "engine", "workflow"]);

export type FailureSource = z.infer<typeof FailureSourceSchema>;

export type FailureClassification = {
  source: FailureSource;
  reason: string;
};

export type FailureInput = {
  gate: string;
  command?: string;
  message: string;
};

const ENGINE_GATES = new Set(["dependencies", "materialize", "page-spec", "tasks"]);

const WORKFLOW_GATES = new Set(["agent", "handoff"]);

const ENGINE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND|Cannot find package/i,
    reason: "A required module is missing from the task environment.",
  },
  {
    pattern:
      /Cannot find module .*(node_modules|eslint|prettier|astro|typescript|tsx|playwright|vitest|vite|@astrojs)/i,
    reason: "A required tool or package is missing from the task environment.",
  },
  {
    pattern: /command not found|not recognized as an internal or external command/i,
    reason: "A required command is missing from the task environment.",
  },
  {
    pattern: /Executable doesn't exist|playwright install|is not installed/i,
    reason: "A required tool or browser is not installed in the task environment.",
  },
  {
    pattern: /\bEACCES\b|\bEPERM\b|Permission denied/i,
    reason: "The task environment denied access to a required resource.",
  },
  {
    pattern: /spawn .*\bENOENT\b|node_modules.*(missing|not found|does not exist)/i,
    reason: "The task environment is missing a required dependency tree.",
  },
  {
    pattern: /maximum (?:number of )?steps|step limit/i,
    reason: "The agent exhausted its step budget before completing the task contract.",
  },
  {
    pattern: /Internal service failure|session\/set_mode/i,
    reason: "The agent service failed before the task could run.",
  },
  {
    pattern: /\bmissing spec\b/i,
    reason: "The page specification or copy contract is incomplete for this task.",
  },
  {
    pattern: /\bETIMEDOUT\b/,
    reason: "A task tool exceeded the environment timeout.",
  },
  {
    pattern:
      /\bEADDRINUSE\b|\bECONNREFUSED\b|\bENOTFOUND\b|\bEAI_AGAIN\b|\bEBADENGINE\b|\bEINTEGRITY\b/i,
    reason: "The task environment could not run a required tool or service.",
  },
];

const WORKFLOW_PATTERNS: RegExp[] = [
  /handoff/i,
  /protected files changed/i,
  /builder produced no file changes/i,
  /handoff listed no files/i,
];

export function classifyFailure(input: FailureInput): FailureClassification {
  const message = `${input.command ?? ""}\n${input.message}`;

  for (const candidate of ENGINE_PATTERNS) {
    if (candidate.pattern.test(message)) {
      return { source: "engine", reason: candidate.reason };
    }
  }

  if (ENGINE_GATES.has(input.gate)) {
    return {
      source: "engine",
      reason: `The task environment or workflow contract failed at "${input.gate}".`,
    };
  }

  if (WORKFLOW_GATES.has(input.gate)) {
    return {
      source: "workflow",
      reason: `The agent workflow failed at "${input.gate}".`,
    };
  }

  if (WORKFLOW_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      source: "workflow",
      reason: "The agent did not complete the workflow handoff contract.",
    };
  }

  return {
    source: "code",
    reason: "The generated product code failed a quality gate.",
  };
}

export function shouldRetryFailure(input: {
  attempts: number;
  failureSource?: FailureSource;
  retryable?: boolean;
}): boolean {
  if (input.failureSource === undefined || input.failureSource === "code") {
    return input.attempts < 3;
  }

  return input.retryable === true && input.attempts < 2;
}

export class EngineFailureError extends Error {
  readonly source = "engine" as const;
  readonly gate: string;
  readonly command?: string;

  constructor(input: { gate: string; summary: string; command?: string; cause?: unknown }) {
    super(input.summary, input.cause === undefined ? undefined : { cause: input.cause });
    this.name = "EngineFailureError";
    this.gate = input.gate;
    this.command = input.command;
  }
}

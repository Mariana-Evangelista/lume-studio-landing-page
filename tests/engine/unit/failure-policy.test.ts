import { describe, expect, it } from "vitest";
import { classifyFailure, shouldRetryFailure } from "../../../src/engine/failures/failure";
import { failureNextAction } from "../../../src/mastra/workflows/failure-report";

describe("failure classification", () => {
  it("classifies missing tooling as an engine failure", () => {
    const result = classifyFailure({
      gate: "implement",
      command: "npm run lint",
      message: "Error: Cannot find module 'worktrees/task/node_modules/eslint/bin/eslint.js'",
    });

    expect(result.source).toBe("engine");
  });

  it("classifies a missing handoff as a workflow failure", () => {
    const result = classifyFailure({
      gate: "handoff",
      message: "handoff.json was not written.",
    });

    expect(result.source).toBe("workflow");
  });

  it("classifies a missing spec or copy contract as an engine failure", () => {
    const result = classifyFailure({
      gate: "handoff",
      command: "handoff.json",
      message: "Missing spec: Copy key pages.index.sections.about-introduction has no headline.",
    });

    expect(result.source).toBe("engine");
  });

  it("classifies agent step exhaustion as an engine failure", () => {
    const result = classifyFailure({
      gate: "agent-step-limit",
      command: "agent.generate",
      message: "The maximum number of steps for this agent have been reached.",
    });

    expect(result.source).toBe("engine");
  });

  it("classifies permission denied on an owned contract as an engine failure", () => {
    const result = classifyFailure({
      gate: "agent",
      command: "edit",
      message: "Permission denied: edit src/styles/global.css",
    });

    expect(result.source).toBe("engine");
  });

  it("classifies a lint rule violation as a code failure", () => {
    const result = classifyFailure({
      gate: "implement",
      command: "npm run lint",
      message: "  12:3  error  Unexpected any. Specify a different type",
    });

    expect(result.source).toBe("code");
  });

  it("classifies a missing product module as a code failure", () => {
    const result = classifyFailure({
      gate: "implement",
      command: "npm run typecheck",
      message: "Cannot find module './missing-section' or its corresponding type declarations.",
    });

    expect(result.source).toBe("code");
  });
});

describe("failure retry policy", () => {
  it("never retries engine failures", () => {
    expect(shouldRetryFailure({ attempts: 1, failureSource: "engine" })).toBe(false);
  });

  it("retries a transient engine startup failure once", () => {
    expect(shouldRetryFailure({ attempts: 1, failureSource: "engine", retryable: true })).toBe(
      true,
    );
    expect(shouldRetryFailure({ attempts: 2, failureSource: "engine", retryable: true })).toBe(
      false,
    );
  });

  it("never retries workflow failures", () => {
    expect(shouldRetryFailure({ attempts: 1, failureSource: "workflow" })).toBe(false);
    expect(shouldRetryFailure({ attempts: 2, failureSource: "workflow" })).toBe(false);
    expect(shouldRetryFailure({ attempts: 3, failureSource: "workflow" })).toBe(false);
  });

  it("allows three attempts for code failures", () => {
    expect(shouldRetryFailure({ attempts: 1, failureSource: "code" })).toBe(true);
    expect(shouldRetryFailure({ attempts: 2, failureSource: "code" })).toBe(true);
    expect(shouldRetryFailure({ attempts: 3, failureSource: "code" })).toBe(false);
  });

  it("keeps legacy payloads on the code retry budget", () => {
    expect(shouldRetryFailure({ attempts: 1 })).toBe(true);
    expect(shouldRetryFailure({ attempts: 2 })).toBe(true);
    expect(shouldRetryFailure({ attempts: 3 })).toBe(false);
  });
});

describe("failure next action", () => {
  it("points a transient startup failure to a retry", () => {
    const action = failureNextAction({
      source: "engine",
      gate: "agent-startup",
      gateErrors: [
        {
          gate: "agent-startup",
          command: "selectAgentMode",
          summary: "Internal service failure",
          artifacts: [],
          source: "engine",
          diagnostics: { retryable: true },
        },
      ],
    });

    expect(action).toContain("Retry the run");
    expect(action).toContain("worktree");
  });

  it("points a permanent startup failure to configuration", () => {
    const action = failureNextAction({
      source: "engine",
      gate: "agent-startup",
      gateErrors: [],
    });

    expect(action).toContain("configuration");
  });
});

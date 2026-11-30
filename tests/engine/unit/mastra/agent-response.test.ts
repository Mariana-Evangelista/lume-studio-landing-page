import { describe, expect, it } from "vitest";
import {
  agentResponseExcerpt,
  agentResponseText,
  isStepLimitReached,
} from "../../../../src/mastra/workflows/steps/agent-response";

describe("agent response helpers", () => {
  it("detects the step limit message emitted by the agent", () => {
    expect(
      isStepLimitReached("The maximum number of steps for this agent have been reached."),
    ).toBe(true);
  });

  it("detects the shorter step limit message", () => {
    expect(isStepLimitReached("Maximum steps for this agent have been reached.")).toBe(true);
  });

  it("does not treat a normal completion as a step limit", () => {
    expect(isStepLimitReached("Architecture audit complete.")).toBe(false);
  });

  it("reads text from an agent response object", () => {
    expect(agentResponseText({ text: "done" })).toBe("done");
  });

  it("truncates long agent responses", () => {
    expect(agentResponseExcerpt("a".repeat(5000))).toContain("response truncated");
  });
});

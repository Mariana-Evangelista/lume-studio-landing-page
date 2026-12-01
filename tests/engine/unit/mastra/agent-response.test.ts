import { describe, expect, it } from "vitest";
import {
  agentResponseExcerpt,
  agentResponseForDetection,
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

  it("detects the shorter step limit wording", () => {
    expect(isStepLimitReached("Step limit reached for this agent.")).toBe(true);
  });

  it("detects a step limit notice stored in a reasoning part", () => {
    const response = {
      text: "Handoff valid.",
      response: {
        dbMessages: [
          {
            content: [
              {
                type: "reasoning",
                text: "The maximum number of steps allowed for this agent has been reached.",
              },
            ],
          },
        ],
      },
    };

    expect(isStepLimitReached(agentResponseForDetection(response))).toBe(true);
  });

  it("keeps a normal agent response free of step limit matches", () => {
    const response = {
      text: "Handoff valid.",
      response: {
        dbMessages: [{ content: [{ type: "text", text: "Foundation is complete." }] }],
      },
    };

    expect(isStepLimitReached(agentResponseForDetection(response))).toBe(false);
  });

  it("reads text from an agent response object", () => {
    expect(agentResponseText({ text: "done" })).toBe("done");
  });

  it("truncates long agent responses", () => {
    expect(agentResponseExcerpt("a".repeat(5000))).toContain("response truncated");
  });
});

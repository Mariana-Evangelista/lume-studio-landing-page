import { describe, expect, it } from "vitest";
import { runSanityPilot } from "../../../../scripts/pilots/deterministic";

describe("deterministic pilot: Sanity integration drift", () => {
  it("passes without Sanity and reports drift in both directions", async () => {
    const scenarios = await runSanityPilot();

    expect(scenarios).toHaveLength(5);
    expect(scenarios.map((scenario) => scenario.name)).toEqual(
      expect.arrayContaining([
        "sanity:disabled without client",
        "sanity:disabled with client",
        "sanity:enabled without client",
        "sanity:enabled with client",
        "sanity:disabled with sanity config",
      ]),
    );

    for (const scenario of scenarios) {
      expect(scenario.errors).toEqual([]);
      expect(scenario.success).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import { runSanityPilot } from "../../../../scripts/pilots/deterministic";

describe("deterministic pilot: Sanity integration drift", () => {
  it("passes without Sanity and reports drift in both directions", async () => {
    const scenarios = await runSanityPilot();

    expect(scenarios).toHaveLength(12);
    expect(scenarios.map((scenario) => scenario.name)).toEqual(
      expect.arrayContaining([
        "sanity:disabled without client",
        "sanity:disabled with client",
        "sanity:enabled without client",
        "sanity:enabled with client",
        "sanity:sanity preview off",
        "sanity:enabled without admin",
        "sanity:disabled with sanity config",
        "sanity:preview on-demand without adapter",
        "sanity:preview adapter package missing",
        "sanity:preview without sanity",
        "sanity:admin without noindex",
        "sanity:preview and admin private",
      ]),
    );

    for (const scenario of scenarios) {
      expect(scenario.errors).toEqual([]);
      expect(scenario.success).toBe(true);
    }
  });
});

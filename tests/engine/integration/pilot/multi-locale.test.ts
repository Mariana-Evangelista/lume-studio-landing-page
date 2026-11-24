import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runMultiLocalePilot } from "../../../../scripts/pilots/deterministic";

const repoRoot = join(__dirname, "../../../..");

describe("deterministic pilot: multi-locale", () => {
  it("materializes per-locale content and i18n modules from a prototype copy", async () => {
    const result = await runMultiLocalePilot({ repoRoot });

    expect(result.errors).toEqual([]);
    expect(result.success).toBe(true);

    const passed = new Set(result.checks.filter((check) => check.passed).map((check) => check.name));
    expect(passed).toContain("prototype copy is valid");
    expect(passed).toContain("generated src/static-data/en/site-content.ts");
    expect(passed).toContain("generated src/static-data/pt-br/site-content.ts");
    expect(passed).toContain("generated src/i18n/routing.ts");
    expect(passed).toContain("generated src/i18n/locale.ts");
    expect(passed).toContain("generated src/i18n/content.ts");
    expect(passed).toContain("localization check passes");
  }, 60_000);
});

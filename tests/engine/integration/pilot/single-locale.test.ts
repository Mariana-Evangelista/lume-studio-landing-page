import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runSingleLocalePilot } from "../../../../scripts/pilots/deterministic";

const repoRoot = join(__dirname, "../../../..");

describe("deterministic pilot: single-locale", () => {
  it("validates the package, extracts the manifest, and materializes the site", async () => {
    const result = await runSingleLocalePilot({ repoRoot });

    expect(result.errors).toEqual([]);
    expect(result.success).toBe(true);

    const passed = new Set(result.checks.filter((check) => check.passed).map((check) => check.name));
    expect(passed).toContain("prototype package is valid");
    expect(passed).toContain("manifest extracts the prototype sections");
    expect(passed).toContain("generated src/static-data/site-content.ts");
    expect(passed).toContain("generated src/static-data/pages.ts");
    expect(passed).toContain("generated src/config/site.ts");
    expect(passed).toContain("generated src/styles/global.css");
    expect(passed).toContain("single-locale does not create src/i18n");
    expect(passed).toContain("localization check passes");
  }, 120_000);
});

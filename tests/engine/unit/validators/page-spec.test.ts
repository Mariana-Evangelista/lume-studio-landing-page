import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { validatePageSpec } from "../../../../src/engine/validators/page-spec";

import validFixture from "../../fixtures/valid/landing-page-example.json" with { type: "json" };
import missingId from "../../fixtures/invalid/missing-project-id.json" with { type: "json" };
import forbiddenLibrary from "../../fixtures/invalid/forbidden-library.json" with { type: "json" };
import nonexistentAsset from "../../fixtures/invalid/nonexistent-asset.json" with { type: "json" };

const ASSETS_BASE = join(__dirname, "../../fixtures/assets");

describe("validatePageSpec (structure + refinements)", () => {
  it("accepts a valid fixture", () => {
    expect(validatePageSpec(validFixture).success).toBe(true);
  });

  it("rejects missing project.id", () => {
    const result = validatePageSpec(missingId);
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.errors.some((e) => e.path === "project.id")).toBe(true);
    }
  });

  it("rejects a library present in both allowed and forbidden", () => {
    const result = validatePageSpec(forbiddenLibrary);
    expect(result.success).toBe(false);

    if (!result.success) {
      const error = result.errors.find((e) => e.code === "library_overlap");
      expect(error).toBeDefined();
      expect(error?.message).toContain("jquery");
    }
  });

  it("rejects a nonexistent asset when assetsBaseDir is provided", () => {
    const result = validatePageSpec(nonexistentAsset, {
      assetsBaseDir: ASSETS_BASE,
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      const error = result.errors.find((e) => e.code === "asset_not_found");
      expect(error?.path).toBe("assets[0].path");
    }
  });

  it("skips asset validation when assetsBaseDir is not provided", () => {
    expect(validatePageSpec(nonexistentAsset).success).toBe(true);
  });
});
import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { validatePageSpec } from "../../../../src/engine/validators/page-spec";

import validFixture from "../../fixtures/valid/landing-page-example.json" with { type: "json" };
import missingId from "../../fixtures/invalid/missing-project-id.json" with { type: "json" };
import forbiddenLibrary from "../../fixtures/invalid/forbidden-library.json" with { type: "json" };
import nonexistentAsset from "../../fixtures/invalid/nonexistent-asset.json" with { type: "json" };

const ASSETS_BASE = join(__dirname, "../../fixtures/assets");

const institutionalFixture = {
  ...validFixture,
  project: { ...validFixture.project, siteType: "institutional" as const },
  content: {
    sections: [],
    pages: [
      {
        id: "home",
        path: "/",
        name: "Home",
        type: "institutional",
        sections: validFixture.content.sections,
      },
      {
        id: "about",
        path: "/about/",
        name: "About",
        type: "content",
        sections: validFixture.content.sections,
      },
    ],
  },
  acceptance: { ...validFixture.acceptance, routes: ["/", "/about/"] },
};

describe("validatePageSpec (structure + refinements)", () => {
  it("accepts a valid fixture", () => {
    expect(validatePageSpec(validFixture).success).toBe(true);
  });

  it("accepts institutional pages", () => {
    expect(validatePageSpec(institutionalFixture).success).toBe(true);
  });

  it("accepts Sanity only when declared and allowed", () => {
    const result = validatePageSpec({
      ...institutionalFixture,
      libraries: {
        ...institutionalFixture.libraries,
        allowed: [...institutionalFixture.libraries.allowed, "@sanity/client"],
      },
      integrations: {
        sanity: { projectId: "project", dataset: "production" },
      },
    });

    expect(result.success).toBe(true);
  });

  it("rejects Sanity dependencies without integrations.sanity", () => {
    const result = validatePageSpec({
      ...institutionalFixture,
      libraries: {
        ...institutionalFixture.libraries,
        allowed: [...institutionalFixture.libraries.allowed, "@sanity/client"],
      },
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(
        result.errors.some((error) => error.code === "sanity_not_requested"),
      ).toBe(true);
    }
  });

  it("rejects a page path missing from acceptance.routes", () => {
    const result = validatePageSpec({
      ...institutionalFixture,
      acceptance: { ...institutionalFixture.acceptance, routes: ["/"] },
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(
        result.errors.some((error) => error.code === "page_route_missing"),
      ).toBe(true);
    }
  });

  it("rejects institutional pages without a home page", () => {
    const result = validatePageSpec({
      ...institutionalFixture,
      content: {
        sections: [],
        pages: institutionalFixture.content.pages.slice(1),
      },
      acceptance: { ...institutionalFixture.acceptance, routes: ["/about/"] },
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(
        result.errors.some((error) => error.code === "home_page_missing"),
      ).toBe(true);
    }
  });

  it("rejects content.pages when project.siteType is landing", () => {
    const result = validatePageSpec({
      ...institutionalFixture,
      project: { ...institutionalFixture.project, siteType: "landing" as const },
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(
        result.errors.some((error) => error.code === "site_type_mismatch"),
      ).toBe(true);
    }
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
import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import validV1 from "../../fixtures/valid/landing-page-example.json" with { type: "json" };
import validV2 from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

describe("normalizePageSpec", () => {
  it("normalizes a v1 page spec to v2", () => {
    const result = normalizePageSpec(validV1);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.sourceVersion).toBe(1);
    expect(result.data.project.defaultLocale).toBe("en");
    expect(result.data.project.locales).toEqual(["en"]);
    expect(result.data.designReference).toMatchObject({
      type: "image",
      imagePath: validV1.visualReference.imagePath,
    });
    expect(result.data.deployment).toEqual({
      mode: "server",
      adapter: "node",
      prerender: [],
    });
    expect(result.data.content.sections[0]?.copy).toEqual(validV1.content.sections[0]?.copy);
    expect(result.data.legacy).toMatchObject({
      brand: validV1.brand,
      assets: validV1.assets,
      skills: validV1.skills,
    });
  });

  it("keeps a v2 page spec as v2", () => {
    const result = normalizePageSpec(validV2);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.sourceVersion).toBe(2);
    expect(result.data.schemaVersion).toBe(2);
    expect(result.data.designReference.type).toBe("prototype");
  });

  it("reports invalid input", () => {
    const result = normalizePageSpec({ project: {} });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

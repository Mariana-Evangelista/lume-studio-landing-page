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
      pipeline: "none",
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

  it("renames the legacy home page id to index", () => {
    const input = structuredClone(validV2) as unknown as {
      project: { siteType: string };
      content: { pages: Array<Record<string, unknown>> };
      acceptance: { routes: string[] };
    };
    input.project.siteType = "institutional";
    input.content = {
      pages: [
        {
          id: "home",
          path: "/",
          name: "Home",
          type: "institutional",
          source: "index.html",
          sections: [{ id: "hero", type: "hero", order: 0, copyKey: "hero" }],
        },
      ],
    };
    input.acceptance.routes = ["/"];

    const result = normalizePageSpec(input);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.content.pages[0]?.id).toBe("index");
  });

  it("reindexes sections to 0..N-1 in declared order", () => {
    const input = structuredClone(validV2) as unknown as {
      content: { sections: Array<Record<string, unknown>> };
    };
    input.content.sections = [
      { id: "hero", type: "hero", order: 4, copyKey: "hero" },
      { id: "features", type: "features", order: 9, copyKey: "features" },
    ];

    const result = normalizePageSpec(input);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.content.sections.map((section) => [section.id, section.order])).toEqual([
      ["hero", 0],
      ["features", 1],
    ]);
  });
});

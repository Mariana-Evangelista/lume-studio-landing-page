import { describe, expect, it } from "vitest";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import type { PrototypePackageInput } from "../../../../scripts/page-spec/inputs";
import { completeGeneratedPageSpec } from "../../../../scripts/page-spec/reconcile";
import type { RulesNotFound, RulesSections } from "../../../../scripts/page-spec/rules";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

function spec(): PageSpecV2 {
  return JSON.parse(JSON.stringify(single)) as PageSpecV2;
}

function prototype(overrides: Partial<PrototypePackageInput> = {}): PrototypePackageInput {
  return {
    root: "prototype",
    entry: "index.html",
    copy: {},
    report: {
      structure: {
        pages: [{ file: "index.html", slug: "index", sections: ["hero", "features"] }],
      },
    },
    pages: [{ path: "index.html", html: "" }],
    screenshots: [],
    fonts: [],
    fontErrors: [],
    warnings: [],
    ...overrides,
  };
}

function rules(overrides: Partial<RulesSections> = {}): RulesSections {
  return {
    global: [
      { id: "hero", type: "hero", order: 0, copyKey: "hero" },
      { id: "features", type: "features", order: 1, copyKey: "features" },
    ],
    byPage: {},
    ...overrides,
  };
}

describe("completeGeneratedPageSpec", () => {
  it("adds a missing prototype section when visible copy exists", () => {
    const input = spec();
    input.content.sections = [
      { id: "hero", type: "hero", order: 0, copyKey: "hero", responsive: {} },
    ];

    const result = completeGeneratedPageSpec(
      input,
      prototype({
        copy: {
          pages: {
            index: {
              sections: {
                hero: { headline: "Hello" },
                features: { title: "Features" },
              },
            },
          },
        },
      }),
      rules(),
      { hasNotFoundPage: false },
    );

    expect(result.errors).toEqual([]);
    expect(result.spec.content.sections.map((section) => section.id)).toEqual(["hero", "features"]);
    expect(result.spec.content.sections[1]?.copyKey).toBe("pages.index.sections.features");
  });

  it("repairs a guidance-only copyKey with the visible key for the same section", () => {
    const input = spec();
    input.content.sections = [
      { id: "hero", type: "hero", order: 0, copyKey: "hero", responsive: {} },
    ];

    const result = completeGeneratedPageSpec(
      input,
      prototype({
        report: {
          structure: {
            pages: [{ file: "index.html", slug: "index", sections: ["hero"] }],
          },
        },
        copy: {
          hero: { guidance: "Describe the hero" },
          pages: { index: { sections: { hero: { headline: "Hello" } } } },
        },
      }),
      rules({ global: [] }),
      { hasNotFoundPage: false },
    );

    expect(result.errors).toEqual([]);
    expect(result.spec.content.sections[0]?.copyKey).toBe("pages.index.sections.hero");
  });

  it("takes section type, order and source from rules and the prototype", () => {
    const input = spec();
    input.content.sections = [
      { id: "hero", type: "generated", order: 9, copyKey: "hero", responsive: {} },
    ];

    const result = completeGeneratedPageSpec(
      input,
      prototype({
        copy: {
          pages: { index: { sections: { hero: { headline: "Hello" } } } },
        },
      }),
      rules({
        global: [{ id: "hero", type: "hero", order: 0, copyKey: "hero" }],
      }),
      { hasNotFoundPage: false },
    );

    expect(result.spec.content.sections[0]).toMatchObject({
      id: "hero",
      type: "hero",
      order: 0,
      source: "index.html",
    });
  });

  it("omits a rules-only section without copy and reports a warning", () => {
    const input = spec();
    input.content.sections = [
      { id: "hero", type: "hero", order: 0, copyKey: "hero", responsive: {} },
    ];

    const result = completeGeneratedPageSpec(
      input,
      prototype({
        report: {
          structure: {
            pages: [{ file: "index.html", slug: "index", sections: ["hero"] }],
          },
        },
        copy: {
          pages: { index: { sections: { hero: { headline: "Hello" } } } },
        },
      }),
      rules(),
      { hasNotFoundPage: false },
    );

    expect(result.spec.content.sections.map((section) => section.id)).toEqual(["hero"]);
    expect(result.warnings.join(" ")).toContain('section "features"');
  });

  it("reports an error when a prototype section has no visible copy", () => {
    const input = spec();
    input.content.sections = [
      { id: "hero", type: "hero", order: 0, copyKey: "hero", responsive: {} },
    ];

    const result = completeGeneratedPageSpec(
      input,
      prototype({
        copy: { pages: { index: { sections: { hero: { headline: "Hello" } } } } },
      }),
      rules({ global: [] }),
      { hasNotFoundPage: false },
    );

    expect(result.errors.join(" ")).toContain('Prototype section "features"');
  });

  it("adds the template default 404 copy when the template has a 404 page", () => {
    const result = completeGeneratedPageSpec(
      spec(),
      prototype({
        copy: {
          pages: {
            index: {
              sections: {
                hero: { headline: "Hello" },
                features: { title: "Features" },
              },
            },
          },
        },
      }),
      rules(),
      { hasNotFoundPage: true },
    );

    expect(result.spec.notFound?.copy.en).toEqual({
      title: "Page not found",
      description: "The page you are looking for does not exist or has moved.",
      backHome: "Back to home",
    });
    expect(result.warnings.join(" ")).toContain("template default 404");
  });

  it("overrides the template default with rules 404 copy", () => {
    const rulesNotFound: RulesNotFound = {
      en: { title: "Lost", description: "No page" },
    };

    const result = completeGeneratedPageSpec(
      spec(),
      prototype({
        copy: {
          pages: {
            index: {
              sections: {
                hero: { headline: "Hello" },
                features: { title: "Features" },
              },
            },
          },
        },
      }),
      rules(),
      { hasNotFoundPage: true, rulesNotFound },
    );

    expect(result.spec.notFound?.copy.en).toEqual({
      title: "Lost",
      description: "No page",
      backHome: "Back to home",
    });
  });

  it("leaves notFound absent when the template has no 404 page", () => {
    const result = completeGeneratedPageSpec(
      spec(),
      prototype({
        copy: {
          pages: {
            index: {
              sections: {
                hero: { headline: "Hello" },
                features: { title: "Features" },
              },
            },
          },
        },
      }),
      rules(),
      { hasNotFoundPage: false },
    );

    expect(result.spec.notFound).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import type { PrototypePackageInput } from "../../../../scripts/page-spec/inputs";
import { missingRequiredFacts } from "../../../../scripts/page-spec/required";
import { VALID_RULES } from "./valid-rules";

function prototype(overrides: Partial<PrototypePackageInput> = {}): PrototypePackageInput {
  return {
    root: "prototype",
    entry: "index.html",
    copy: {},
    report: {
      structure: {
        pages: [{ file: "index.html", slug: "index", sections: ["hero"] }],
      },
    },
    pages: [{ path: "index.html", html: '<section data-section="hero"></section>' }],
    screenshots: [],
    fonts: [],
    fontErrors: [],
    warnings: [],
    ...overrides,
  };
}

describe("missingRequiredFacts", () => {
  it("accepts canonical rules with prototype sections", () => {
    expect(missingRequiredFacts(VALID_RULES, prototype())).toEqual([]);
  });

  it("lists every missing required field", () => {
    const missing = missingRequiredFacts("# ACME\n", prototype({ pages: [], report: {} }));

    expect(missing).toEqual([
      "project.id — missing from ## Project",
      "project.name — missing from ## Project",
      "project.baseUrl — missing from ## Project",
      "project.defaultLocale — missing from ## Locales",
      "routes — missing from ## Routes",
      "content.sections — missing from ## Sections",
      "seo.title — missing from ## SEO",
      "seo.description — missing from ## SEO",
      "seo.canonical — missing from ## SEO",
      "libraries.allowed — missing from ## Libraries",
    ]);
  });

  it("requires rules only when the section exists", () => {
    expect(missingRequiredFacts(`${VALID_RULES}\n\n## Rules\n`, prototype())).toEqual([
      "rules — ## Rules exists but contains no valid rule",
    ]);
    expect(
      missingRequiredFacts(
        `${VALID_RULES}\n\n## Rules\n\n- Keep the layout stable.\n`,
        prototype(),
      ),
    ).toEqual([]);
  });

  it("requires a prototype source for every institutional page", () => {
    const rules = [
      VALID_RULES.replace("- siteType: landing", "- siteType: institutional"),
      "",
      "## Pages",
      "",
      "| id | path | name |",
      "| --- | --- | --- |",
      "| about | /about/ | About |",
    ].join("\n");

    expect(missingRequiredFacts(rules, prototype())).toEqual([
      "pages.about.source — missing from ## Pages",
    ]);
  });

  it("requires Sanity project and dataset when integrations are enabled", () => {
    const rules = [VALID_RULES, "", "## Deployment", "", "- sanity integration: true"].join("\n");

    expect(missingRequiredFacts(rules, prototype())).toEqual([
      "integrations.sanity.projectId — missing from ## Integrations",
      "integrations.sanity.dataset — missing from ## Integrations",
    ]);
  });

  it("reads Sanity project and dataset from the environment when rules omit them", () => {
    const rules = [VALID_RULES, "", "## Deployment", "", "- sanity integration: true"].join("\n");

    expect(
      missingRequiredFacts(rules, prototype(), {
        SANITY_PROJECT_ID: "8f2k1c9a",
        SANITY_DATASET: "production",
      }),
    ).toEqual([]);
  });
});

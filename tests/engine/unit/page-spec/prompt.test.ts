import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { collectCopyKeys, collectPrototypePackage } from "../../../../scripts/page-spec/inputs";
import { buildPageSpecPrompt, summarizeDesignReport } from "../../../../scripts/page-spec/prompt";

const MULTIPAGE_ROOT = join(process.cwd(), "tests", "engine", "fixtures", "prototype-multipage");
const SINGLE_PAGE_ROOT = join(process.cwd(), "tests", "engine", "fixtures", "prototype");

describe("PageSpec prompt", () => {
  it("orders pages deterministically with the entry first and keeps sources relative", async () => {
    const prototype = await collectPrototypePackage(MULTIPAGE_ROOT);
    const prompt = buildPageSpecPrompt({ rules: "# ACME rules", prototype });

    expect(prototype.pages.map((page) => page.path)).toEqual(["index.html", "about.html"]);
    expect(prompt.indexOf("### page source: index.html")).toBeLessThan(
      prompt.indexOf("### page source: about.html"),
    );
    expect(prompt).not.toContain(MULTIPAGE_ROOT);
    expect(prompt).not.toContain("prototype/index.html");
  });

  it("includes the schema, the rules and the missing-facts contract", async () => {
    const prototype = await collectPrototypePackage(SINGLE_PAGE_ROOT);
    const prompt = buildPageSpecPrompt({ rules: "project id: acme-saas", prototype });

    expect(prompt).toContain('"schemaVersion"');
    expect(prompt).toContain("project id: acme-saas");
    expect(prompt).toContain('"missing"');
    expect(prompt).toContain("Never invent copy");
    expect(prompt).toContain("copyKey");
  });

  it("includes environment-resolved Sanity facts", async () => {
    const prototype = await collectPrototypePackage(SINGLE_PAGE_ROOT);
    const prompt = buildPageSpecPrompt({
      rules: "## Deployment\n\n- sanity integration: true",
      prototype,
      resolvedIntegrations: {
        sanity: { projectId: "8f2k1c9a", dataset: "production" },
      },
    });

    expect(prompt).toContain("## Resolved integration facts");
    expect(prompt).toContain("- sanity projectId: 8f2k1c9a");
    expect(prompt).toContain("- sanity dataset: production");
  });

  it("lists copy leaf keys without dumping copy values as JSON", async () => {
    const prototype = await collectPrototypePackage(MULTIPAGE_ROOT);
    const prompt = buildPageSpecPrompt({ rules: "rules", prototype });

    expect(prompt).toContain("- en.nav.brand");
    expect(prompt).toContain("- pt-br.hero.headline");
    expect(prompt).not.toContain('"brand": "ACME"');
  });

  it("summarizes only the design-report fields the generator needs", async () => {
    const prototype = await collectPrototypePackage(SINGLE_PAGE_ROOT);
    const prompt = buildPageSpecPrompt({ rules: "rules", prototype });

    expect(prompt).toContain("Editorial SaaS with warm neutrals");
    expect(prompt).toContain("effectiveTokens");
    expect(prompt).not.toContain("researchCoverage");
  });

  it("separates visible copy keys from guidance-only keys", () => {
    const prompt = buildPageSpecPrompt({
      rules: "rules",
      prototype: {
        root: "prototype",
        entry: "index.html",
        copy: {
          hero: { headline: "Hello" },
          about: { guidance: "Only guidance" },
        },
        pages: [],
        screenshots: [],
        fonts: [],
        fontErrors: [],
        warnings: [],
      },
    });

    const visible = prompt.slice(
      prompt.indexOf("## copy.json visible keys"),
      prompt.indexOf("## copy.json guidance-only keys"),
    );
    const guidance = prompt.slice(prompt.indexOf("## copy.json guidance-only keys"));

    expect(visible).toContain("- hero.headline");
    expect(visible).not.toContain("- about.guidance");
    expect(guidance).toContain("- about.guidance");
  });
});

describe("collectCopyKeys", () => {
  it("flattens nested objects and keeps arrays as leaves", () => {
    expect(
      collectCopyKeys({
        hero: { title: "Title", items: ["one"] },
        empty: {},
      }),
    ).toEqual(["empty", "hero.items", "hero.title"]);
  });
});

describe("summarizeDesignReport", () => {
  it("returns undefined without a report", () => {
    expect(summarizeDesignReport(undefined)).toBeUndefined();
  });

  it("drops unknown design-report fields", () => {
    expect(
      summarizeDesignReport({
        chosenDirection: "Editorial",
        qualityGateResult: "pass",
        researchCoverage: "hidden",
      }),
    ).toEqual({ chosenDirection: "Editorial", qualityGateResult: "pass" });
  });
});

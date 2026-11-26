import { describe, expect, it } from "vitest";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import { applyRulesFacts, parseRulesFacts } from "../../../../scripts/page-spec/facts";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const RULES = [
  "## Project",
  "",
  "- id: lume-studio",
  "- name: Lume Studio - Pilates",
  "- siteType: landing",
  "- baseUrl: https://lumestudio.mevangelista.com",
  "",
  "## Locales",
  "",
  "- defaultLocale: en",
  "- locales: en",
  "",
  "## Routes",
  "",
  "- /",
  "",
  "## SEO",
  "",
  "- title: Lume Studio - Pilates",
  "- description: Pilates that meets you where you are.",
  "- canonical: https://lumestudio.mevangelista.com",
  "- robots: noindex,follow",
  "",
  "## Libraries",
  "",
  "- allowed: astro, react, react-dom, react-icons, sanity, shadcn",
  "- forbidden: jquery",
  "",
  "## Deployment",
  "",
  "- mode: static",
  "- deploy in Vercel",
  "- sanity integration: true",
  "",
  "## Acceptance",
  "",
  "- routes: /",
  "- visualTolerance: 0.1",
  "- maxRepairAttempts: 3",
].join("\n");

function spec(): PageSpecV2 {
  return JSON.parse(JSON.stringify(single)) as PageSpecV2;
}

describe("parseRulesFacts", () => {
  it("reads project, locale, route, SEO, library, deployment and acceptance facts", () => {
    expect(parseRulesFacts(RULES)).toEqual({
      project: {
        id: "lume-studio",
        name: "Lume Studio - Pilates",
        siteType: "landing",
        baseUrl: "https://lumestudio.mevangelista.com",
        defaultLocale: "en",
        locales: ["en"],
      },
      routes: ["/"],
      seo: {
        title: "Lume Studio - Pilates",
        description: "Pilates that meets you where you are.",
        canonical: "https://lumestudio.mevangelista.com",
        robots: "noindex,follow",
      },
      libraries: {
        allowed: ["astro", "react", "react-dom", "react-icons", "sanity", "shadcn"],
        forbidden: ["jquery"],
      },
      deployment: {
        mode: "static",
        adapter: "vercel",
        sanityIntegration: true,
      },
      acceptance: {
        routes: ["/"],
        visualTolerance: 0.1,
        maxRepairAttempts: 3,
      },
    });
  });

  it("returns no facts when the rules file has no matching sections", () => {
    expect(parseRulesFacts("# ACME\n\n- id: acme")).toEqual({});
  });
});

describe("applyRulesFacts", () => {
  it("overrides fields that rules.md states without changing unrelated fields", () => {
    const input = spec();
    const result = applyRulesFacts(input, parseRulesFacts(RULES));

    expect(result.project).toMatchObject({
      id: "lume-studio",
      name: "Lume Studio - Pilates",
      baseUrl: "https://lumestudio.mevangelista.com",
      defaultLocale: "en",
      locales: ["en"],
    });
    expect(result.seo.robots).toBe("noindex,follow");
    expect(result.libraries.allowed).toEqual([
      "astro",
      "react",
      "react-dom",
      "react-icons",
      "sanity",
      "shadcn",
      "@sanity/client",
    ]);
    expect(result.deployment).toMatchObject({ mode: "static", adapter: "vercel" });
    expect(result.acceptance).toEqual({
      routes: ["/"],
      visualTolerance: 0.1,
      maxRepairAttempts: 3,
    });
    expect(input.project.id).toBe("acme-saas");
  });

  it("adds Sanity defaults and removes Sanity when rules disable the integration", () => {
    const enabled = applyRulesFacts(spec(), {
      deployment: { sanityIntegration: true },
    });
    expect(enabled.integrations?.sanity).toMatchObject({
      apiVersion: "2026-01-01",
      preview: { mode: "off", route: "/preview" },
    });
    expect(enabled.libraries.allowed).toContain("@sanity/client");

    const disabled = applyRulesFacts(enabled, {
      deployment: { sanityIntegration: false },
    });
    expect(disabled.integrations?.sanity).toBeUndefined();
    expect(disabled.libraries.allowed).not.toContain("@sanity/client");
  });

  it("does not change a spec when facts are absent", () => {
    expect(applyRulesFacts(spec(), {})).toEqual(spec());
  });
});

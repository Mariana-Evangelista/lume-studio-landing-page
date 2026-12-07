import { describe, expect, it } from "vitest";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import { applyRulesFacts, parseRulesFacts } from "../../../../scripts/page-spec/facts";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const RULES = [
  "## Project",
  "",
  "- id: acme-studio",
  "- name: Acme Studio",
  "- siteType: landing",
  "- baseUrl: https://studio.example.com",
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
  "- title: Acme Studio",
  "- description: A sample studio site.",
  "- canonical: https://studio.example.com",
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
        id: "acme-studio",
        name: "Acme Studio",
        siteType: "landing",
        baseUrl: "https://studio.example.com",
        defaultLocale: "en",
        locales: ["en"],
      },
      routes: ["/"],
      seo: {
        title: "Acme Studio",
        description: "A sample studio site.",
        canonical: "https://studio.example.com",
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

  it("falls back to Sanity environment values when rules enable the integration", () => {
    const facts = parseRulesFacts(RULES, {
      SANITY_PROJECT_ID: "8f2k1c9a",
      SANITY_DATASET: "production",
      SANITY_STUDIO_URL: "https://acme.sanity.studio",
    });

    expect(facts.integrations?.sanity).toEqual({
      projectId: "8f2k1c9a",
      dataset: "production",
      studioUrl: "https://acme.sanity.studio",
    });
  });

  it("reads rules, pages, integrations, behaviors and required selectors", () => {
    const rules = [
      "## Project",
      "",
      "- id: acme-institutional",
      "- name: ACME Institutional",
      "- siteType: institutional",
      "- baseUrl: https://acme.com",
      "",
      "## Locales",
      "",
      "- defaultLocale: en",
      "",
      "## Pages",
      "",
      "| id | path | name | source | type |",
      "| --- | --- | --- | --- | --- |",
      "| index | / | Home | index.html | landing |",
      "| about | /about/ | About | about.html | institutional |",
      "",
      "## Rules",
      "",
      "- Never link fake contact details.",
      "- Keep the background video lightweight.",
      "",
      "## Integrations",
      "",
      "- sanity projectId: 8f2k1c9a",
      "- sanity dataset: production",
      "- sanity studioUrl: https://acme.sanity.studio",
      "",
      "## Behaviors",
      "",
      "- id: open-menu",
      "- trigger: click",
      "- target: '[data-menu]'",
      "- action: Open the menu",
      "- expectedResult: The menu is visible",
      "",
      "## Acceptance",
      "",
      '- requiredSelectors: [data-section="hero"], [data-menu]',
    ].join("\n");

    const facts = parseRulesFacts(rules);

    expect(facts.pages).toEqual([
      { id: "index", path: "/", name: "Home", source: "index.html", type: "landing" },
      {
        id: "about",
        path: "/about/",
        name: "About",
        source: "about.html",
        type: "institutional",
      },
    ]);
    expect(facts.rules).toEqual([
      "Never link fake contact details.",
      "Keep the background video lightweight.",
    ]);
    expect(facts.integrations?.sanity).toEqual({
      projectId: "8f2k1c9a",
      dataset: "production",
      studioUrl: "https://acme.sanity.studio",
    });
    expect(facts.behaviors).toEqual([
      {
        id: "open-menu",
        trigger: "click",
        target: "[data-menu]",
        action: "Open the menu",
        expectedResult: "The menu is visible",
      },
    ]);
    expect(facts.acceptance?.requiredSelectors).toEqual(['[data-section="hero"]', "[data-menu]"]);
  });
});

describe("applyRulesFacts", () => {
  it("overrides fields that rules.md states without changing unrelated fields", () => {
    const input = spec();
    const result = applyRulesFacts(input, parseRulesFacts(RULES));

    expect(result.project).toMatchObject({
      id: "acme-studio",
      name: "Acme Studio",
      baseUrl: "https://studio.example.com",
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
      "@sanity/astro",
      "@astrojs/vercel",
    ]);
    expect(result.deployment).toMatchObject({ mode: "static", adapter: "vercel" });
    expect(result.acceptance).toEqual({
      routes: ["/"],
      visualTolerance: 0.1,
      maxRepairAttempts: 3,
    });
    expect(input.project.id).toBe("acme-saas");
  });

  it("applies Sanity facts read from the environment", () => {
    const result = applyRulesFacts(
      spec(),
      parseRulesFacts(RULES, {
        SANITY_PROJECT_ID: "8f2k1c9a",
        SANITY_DATASET: "production",
      }),
    );

    expect(result.integrations?.sanity).toMatchObject({
      projectId: "8f2k1c9a",
      dataset: "production",
      apiVersion: "2026-01-01",
    });
  });

  it("adds Sanity defaults and removes Sanity when rules disable the integration", () => {
    const enabled = applyRulesFacts(spec(), {
      deployment: { sanityIntegration: true },
    });
    expect(enabled.integrations?.sanity).toMatchObject({
      apiVersion: "2026-01-01",
      releases: false,
      preview: { mode: "on-demand", route: "/preview" },
    });
    expect(enabled.libraries.allowed).toContain("@sanity/client");
    expect(enabled.libraries.allowed).toContain("@sanity/astro");

    const disabled = applyRulesFacts(enabled, {
      deployment: { sanityIntegration: false },
    });
    expect(disabled.integrations?.sanity).toBeUndefined();
    expect(disabled.libraries.allowed).not.toContain("@sanity/client");
  });

  it("lifts an off preview to on-demand and adds the host package", () => {
    const base = applyRulesFacts(spec(), {
      deployment: { sanityIntegration: true, adapter: "vercel" },
    });
    if (base.integrations?.sanity) {
      base.integrations.sanity.preview = { mode: "off", route: "/preview" };
    }

    const result = applyRulesFacts(base, { deployment: { sanityIntegration: true } });

    expect(result.integrations?.sanity?.preview.mode).toBe("on-demand");
    expect(result.libraries.allowed).toContain("@sanity/astro");
    expect(result.libraries.allowed).toContain("@astrojs/vercel");
  });

  it("does not change a spec when facts are absent", () => {
    expect(applyRulesFacts(spec(), {})).toEqual(spec());
  });

  it("applies rules, pages, integrations, behaviors and required selectors", () => {
    const result = applyRulesFacts(spec(), {
      project: { siteType: "institutional" },
      pages: [{ id: "about", path: "/about/", name: "About", source: "about.html" }],
      rules: ["Never link fake contact details."],
      integrations: { sanity: { projectId: "acme", dataset: "production" } },
      behaviors: [
        {
          id: "open-menu",
          trigger: "click",
          target: "[data-menu]",
          action: "Open the menu",
          expectedResult: "The menu is visible",
        },
      ],
      acceptance: { requiredSelectors: ["[data-menu]"] },
    });

    expect(result.project.siteType).toBe("institutional");
    expect(result.content.pages).toMatchObject([
      { id: "about", path: "/about/", name: "About", source: "about.html" },
    ]);
    expect(result.rules).toEqual(["Never link fake contact details."]);
    expect(result.integrations?.sanity).toMatchObject({
      projectId: "acme",
      dataset: "production",
    });
    expect(result.behaviors[0]?.id).toBe("open-menu");
    expect(result.acceptance.requiredSelectors).toEqual(["[data-menu]"]);
  });
});

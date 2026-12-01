import { describe, expect, it } from "vitest";
import { PageSpecV2Schema } from "../../../../src/engine/schemas";
import validSingle from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };
import validMulti from "../../fixtures/page-spec-v2/valid-multilocale.json" with { type: "json" };
import invalidLocales from "../../fixtures/page-spec-v2/invalid-locales.json" with { type: "json" };

describe("PageSpecV2Schema", () => {
  it("parses a single-locale prototype spec", () => {
    const result = PageSpecV2Schema.safeParse(validSingle);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.project.defaultLocale).toBe("en");
    expect(result.data.project.locales).toEqual(["en"]);
    expect(result.data.designReference.type).toBe("prototype");
    expect(result.data.deployment.mode).toBe("static");
  });

  it("fills locales with the default locale when omitted", () => {
    const result = PageSpecV2Schema.safeParse({
      ...validSingle,
      project: { ...validSingle.project, locales: [] },
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.project.locales).toEqual(["en"]);
  });

  it("parses a multi-locale institutional spec", () => {
    const result = PageSpecV2Schema.safeParse(validMulti);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.project.locales).toEqual(["en", "pt-br"]);
    expect(result.data.content.pages?.map((page) => page.path)).toEqual(["/", "/pt-br/"]);
  });

  it("rejects locales that do not include the default locale", () => {
    const result = PageSpecV2Schema.safeParse(invalidLocales);

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path.join(".") === "project.locales")).toBe(
      true,
    );
  });

  it("defaults rules to an empty array and preserves declared rules", () => {
    const withoutRules = PageSpecV2Schema.safeParse(validSingle);
    expect(withoutRules.success).toBe(true);
    if (!withoutRules.success) return;
    expect(withoutRules.data.rules).toEqual([]);

    const withRules = PageSpecV2Schema.safeParse({
      ...validSingle,
      rules: ["Never link fake contact details."],
    });
    expect(withRules.success).toBe(true);
    if (!withRules.success) return;
    expect(withRules.data.rules).toEqual(["Never link fake contact details."]);
  });

  it("defaults deployment to static when omitted", () => {
    const withoutDeployment = { ...validSingle };
    delete (withoutDeployment as { deployment?: unknown }).deployment;
    const result = PageSpecV2Schema.safeParse(withoutDeployment);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.deployment.mode).toBe("static");
  });

  it("requires an adapter for server deployment", () => {
    const result = PageSpecV2Schema.safeParse({
      ...validSingle,
      deployment: { mode: "server" },
    });

    expect(result.success).toBe(false);
  });
});

describe("PageSpecV2Schema draft preview", () => {
  const withPreview = (preview: Record<string, unknown>, deployment?: Record<string, unknown>) => ({
    ...validSingle,
    integrations: {
      sanity: { projectId: "fixture", dataset: "production", preview },
    },
    ...(deployment ? { deployment } : {}),
  });

  it("defaults preview to on-demand", () => {
    const result = PageSpecV2Schema.safeParse({
      ...validSingle,
      deployment: { ...validSingle.deployment, adapter: "vercel" },
      integrations: { sanity: { projectId: "fixture", dataset: "production" } },
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.integrations.sanity?.preview.mode).toBe("on-demand");
    expect(result.data.integrations.sanity?.preview.route).toBe("/preview");
  });

  it("requires deployment.adapter for on-demand preview", () => {
    const result = PageSpecV2Schema.safeParse(withPreview({ mode: "on-demand" }));

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path.join(".") === "deployment.adapter")).toBe(
      true,
    );
  });

  it("accepts on-demand preview with a declared host", () => {
    const result = PageSpecV2Schema.safeParse(
      withPreview({ mode: "on-demand" }, { mode: "static", adapter: "vercel" }),
    );

    expect(result.success).toBe(true);
  });

  it("rejects build preview with a server adapter", () => {
    const result = PageSpecV2Schema.safeParse(
      withPreview({ mode: "build", origin: "https://preview.acme.com" }, { adapter: "node" }),
    );

    expect(result.success).toBe(false);
  });

  it("requires preview.origin for build preview", () => {
    const result = PageSpecV2Schema.safeParse(withPreview({ mode: "build" }));

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.error.issues.some(
        (issue) => issue.path.join(".") === "integrations.sanity.preview.origin",
      ),
    ).toBe(true);
  });

  it("rejects a preview origin that matches the production URL", () => {
    const result = PageSpecV2Schema.safeParse(
      withPreview({ mode: "build", origin: "https://acme.com/" }),
    );

    expect(result.success).toBe(false);
  });

  it("rejects a prerendered preview route", () => {
    const result = PageSpecV2Schema.safeParse(
      withPreview(
        { mode: "on-demand" },
        { mode: "static", adapter: "node", prerender: ["/preview"] },
      ),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.error.issues.some((issue) => issue.path.join(".") === "deployment.prerender"),
    ).toBe(true);
  });
});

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
    expect(result.error.issues.some((issue) => issue.path.join(".") === "project.locales")).toBe(true);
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

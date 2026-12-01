import { describe, expect, it } from "vitest";
import { validatePageSpecV2 } from "../../../../src/engine/validators/page-spec-v2";
import validSingle from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };
import validMulti from "../../fixtures/page-spec-v2/valid-multilocale.json" with { type: "json" };
import invalidLocales from "../../fixtures/page-spec-v2/invalid-locales.json" with { type: "json" };
import invalidRoute from "../../fixtures/page-spec-v2/invalid-route.json" with { type: "json" };
import invalidMissingSource from "../../fixtures/page-spec-v2/invalid-missing-source.json" with { type: "json" };

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function hasError(result: ReturnType<typeof validatePageSpecV2>, code: string): boolean {
  return !result.success && result.errors.some((error) => error.code === code);
}

describe("validatePageSpecV2", () => {
  it("accepts a valid single-locale spec", () => {
    const result = validatePageSpecV2(validSingle);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.sourceVersion).toBe(2);
  });

  it("accepts a valid multi-locale spec", () => {
    const result = validatePageSpecV2(validMulti);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.project.locales).toEqual(["en", "pt-br"]);
  });

  it("rejects invalid locale lists", () => {
    const result = validatePageSpecV2(invalidLocales);

    expect(result.success).toBe(false);
  });

  it("rejects routes without a leading slash", () => {
    const result = validatePageSpecV2(invalidRoute);

    expect(hasError(result, "route_invalid")).toBe(true);
  });

  it("requires a prototype source for pages", () => {
    const result = validatePageSpecV2(invalidMissingSource);

    expect(hasError(result, "prototype_source_missing")).toBe(true);
  });

  it("rejects locale-prefixed routes in single-locale projects", () => {
    const spec = clone(validSingle);
    spec.acceptance.routes = ["/en/"];

    const result = validatePageSpecV2(spec);

    expect(hasError(result, "locale_route_forbidden")).toBe(true);
  });

  it("rejects a default-locale prefix in multi-locale projects", () => {
    const spec = clone(validMulti);
    spec.acceptance.routes = ["/", "/en/", "/pt-br/"];

    const result = validatePageSpecV2(spec);

    expect(hasError(result, "default_locale_prefix_forbidden")).toBe(true);
  });

  it("requires one route per non-default locale", () => {
    const spec = clone(validMulti);
    spec.acceptance.routes = ["/"];

    const result = validatePageSpecV2(spec);

    expect(hasError(result, "locale_route_missing")).toBe(true);
  });

  it("rejects libraries that are both allowed and forbidden", () => {
    const spec = clone(validSingle);
    spec.libraries.allowed = ["astro", "jquery"];
    spec.libraries.forbidden = ["jquery"];

    const result = validatePageSpecV2(spec);

    expect(hasError(result, "library_overlap")).toBe(true);
  });

  it("requires @sanity/client when Sanity is enabled", () => {
    const spec = clone(validSingle) as Record<string, unknown>;
    spec.deployment = { ...(spec.deployment as Record<string, unknown>), adapter: "vercel" };
    spec.integrations = { sanity: {} };

    const result = validatePageSpecV2(spec);

    expect(hasError(result, "sanity_library_missing")).toBe(true);
  });

  it("rejects preview mode off when Sanity is enabled", () => {
    const spec = clone(validSingle) as Record<string, unknown>;
    spec.deployment = { ...(spec.deployment as Record<string, unknown>), adapter: "vercel" };
    spec.integrations = { sanity: { preview: { mode: "off" } } };
    spec.libraries = {
      ...(spec.libraries as Record<string, unknown>),
      allowed: [...validSingle.libraries.allowed, "@sanity/client"],
    };

    const result = validatePageSpecV2(spec);

    expect(hasError(result, "sanity_preview_off")).toBe(true);
  });
});

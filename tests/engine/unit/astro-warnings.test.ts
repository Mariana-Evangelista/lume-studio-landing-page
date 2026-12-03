import { describe, expect, it } from "vitest";
import { findAstroRouteCollisions } from "../../../src/engine/checks/astro-warnings";

const COLLISION_OUTPUT = `15:44:04 [WARN] [router] The route "/admin" is defined in both "src/pages/admin/index.astro" and "node_modules/@sanity/astro/dist/studio/studio-route-hash.astro". A static route cannot be defined more than once.
15:44:04 [WARN] [router] A collision will result in a hard error in following versions of Astro.`;

describe("findAstroRouteCollisions", () => {
  it("detects a duplicate static route warning", () => {
    expect(findAstroRouteCollisions(COLLISION_OUTPUT)).toEqual([
      '15:44:04 [WARN] [router] The route "/admin" is defined in both "src/pages/admin/index.astro" and "node_modules/@sanity/astro/dist/studio/studio-route-hash.astro". A static route cannot be defined more than once.',
      "15:44:04 [WARN] [router] A collision will result in a hard error in following versions of Astro.",
    ]);
  });

  it("ignores unrelated router and build warnings", () => {
    const output = [
      "[WARN] [router] A custom 404 page was not found.",
      "[WARN] [build] Some unrelated warning.",
      "15:44:04 [INFO] [router] Routes generated.",
    ].join("\n");

    expect(findAstroRouteCollisions(output)).toEqual([]);
  });

  it("deduplicates repeated warnings", () => {
    expect(findAstroRouteCollisions(`${COLLISION_OUTPUT}\n${COLLISION_OUTPUT}`)).toHaveLength(2);
  });

  it("returns nothing for empty output", () => {
    expect(findAstroRouteCollisions("")).toEqual([]);
  });
});

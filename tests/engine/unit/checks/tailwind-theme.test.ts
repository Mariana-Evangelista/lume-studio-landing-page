import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  findThemeName,
  parseThemeCss,
  parseRem,
} from "../../../../src/engine/checks/tailwind-theme";

describe("parseThemeCss", () => {
  it("keeps preflight and custom tokens in the single product stylesheet", async () => {
    const css = await readFile(resolve(process.cwd(), "src/styles/global.css"), "utf8");
    const theme = parseThemeCss(css);

    expect(css).toContain('@import "tailwindcss";');
    expect(css).toContain("@theme");
    expect(theme.colors.get("#2563eb")).toBe("brand-primary");
    expect(theme.colors.get("#ffffff")).toBe("surface");
  });

  it("exposes the Tailwind v4 container scale for width utilities", () => {
    const theme = parseThemeCss("");

    expect(findThemeName(theme.containers, 24)).toBe("sm");
    expect(findThemeName(theme.containers, 28)).toBe("md");
    expect(findThemeName(theme.containers, 32)).toBe("lg");
    expect(findThemeName(theme.containers, 36)).toBe("xl");
    expect(findThemeName(theme.containers, 42)).toBe("2xl");
  });

  it("normalizes rem and px values", () => {
    expect(parseRem("2rem")).toBe(2);
    expect(parseRem("32px")).toBe(2);
    expect(parseRem("calc(100%-2rem)")).toBeUndefined();
  });
});

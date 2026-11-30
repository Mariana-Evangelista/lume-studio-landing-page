import { describe, expect, it } from "vitest";
import { ManifestTextSchema } from "../../../src/engine/schemas";
import {
  checkManifestTexts,
  normalizeVisibleText,
} from "../../../src/mastra/workflows/steps/visual-text";

function text(
  value: string,
  options: Partial<{ truncated: boolean; allowedTruncation: boolean }> = {},
) {
  return ManifestTextSchema.parse({
    text: value,
    tag: "p",
    ...options,
  });
}

describe("visual gate text checks", () => {
  it("normalizes whitespace and non-breaking spaces", () => {
    expect(normalizeVisibleText("  Build\u00a0faster\nwith ACME  ")).toBe("Build faster with ACME");
  });

  it("accepts manifest texts present in the built section", () => {
    const check = checkManifestTexts({
      viewport: "desktop",
      sectionId: "hero",
      expected: [text("Build faster"), text("Ship in minutes.")],
      actualText: "  Build   faster\nShip in minutes. ",
    });

    expect(check.missing).toEqual([]);
  });

  it("fails a text that the screenshot crop hid", () => {
    const check = checkManifestTexts({
      viewport: "desktop",
      sectionId: "hero",
      expected: [text("Build faster with ACME")],
      actualText: "Build fast",
    });

    expect(check.missing).toEqual(["Build faster with ACME"]);
  });

  it("reports truncation only when it is not explicitly allowed", () => {
    const check = checkManifestTexts({
      viewport: "desktop",
      sectionId: "hero",
      expected: [
        text("A long headline", { truncated: true }),
        text("An allowed title", { truncated: true, allowedTruncation: true }),
      ],
      actualText: "A long headline and an allowed title",
    });

    expect(check.truncated).toEqual(["A long headline"]);
  });
});

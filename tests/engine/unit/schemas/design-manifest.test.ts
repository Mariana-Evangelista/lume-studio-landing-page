import { describe, expect, it } from "vitest";
import { DesignManifestSchema, ManifestTextSchema } from "../../../../src/engine/schemas";

describe("design manifest text schema", () => {
  it("defaults section texts and page texts to empty records", () => {
    const manifest = DesignManifestSchema.parse({
      generatedAt: "2026-01-01T00:00:00.000Z",
      prototypeHash: "sha256:test",
      viewports: [
        {
          name: "desktop",
          width: 1440,
          height: 1024,
          deviceScaleFactor: 1,
          isMobile: false,
        },
      ],
      sections: [{ id: "hero", selector: "#hero" }],
    });

    expect(manifest.sections[0]?.texts).toEqual({});
    expect(manifest.pageTexts).toEqual({});
  });

  it("fills text metadata defaults", () => {
    const text = ManifestTextSchema.parse({ text: "Ship faster", tag: "h1" });

    expect(text).toMatchObject({
      role: "other",
      truncated: false,
      allowedTruncation: false,
      assignedFrom: "section",
    });
  });
});

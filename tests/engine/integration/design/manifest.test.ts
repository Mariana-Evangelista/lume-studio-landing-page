import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DesignManifestSchema } from "../../../../src/engine/schemas";
import { extractDesignManifest } from "../../../../scripts/design/extract-manifest";

const FIXTURE = join(__dirname, "../../fixtures/prototype");

describe("extractDesignManifest", () => {
  it("extracts sections, tokens, animations, interactions and screenshots", async () => {
    const outputDir = await mkdtemp(join(tmpdir(), "design-manifest-"));
    try {
      const result = await extractDesignManifest({
        root: FIXTURE,
        pageId: "home",
        captureScreenshots: true,
        screenshotDir: outputDir,
        outputPath: join(outputDir, "design-manifest.json"),
      });

      expect(result.manifest.sections.map((section) => section.id)).toEqual([
        "nav",
        "hero",
        "features",
      ]);
      expect(result.manifest.viewports.map((viewport) => viewport.name)).toEqual([
        "desktop",
        "laptop",
        "tablet",
        "mobile",
      ]);
      expect(result.manifest.globalTokens["--color-accent"]).toBe("#2563eb");
      expect(
        result.manifest.sections.find((section) => section.id === "hero")?.animations,
      ).toHaveLength(1);
      expect(
        result.manifest.sections.find((section) => section.id === "nav")?.interactions[0]?.trigger,
      ).toBe("click");

      const heroTexts =
        result.manifest.sections.find((section) => section.id === "hero")?.texts.desktop ?? [];
      expect(heroTexts.find((text) => text.text === "Build faster with ACME")?.role).toBe(
        "heading",
      );
      expect(heroTexts.find((text) => text.text === "Start free")?.role).toBe("link");
      expect(
        heroTexts.find(
          (text) => text.text === "This note is intentionally longer than the visible line.",
        )?.truncated,
      ).toBe(true);
      expect(heroTexts.find((text) => text.text === "Short allowed note")?.allowedTruncation).toBe(
        true,
      );
      expect(heroTexts.map((text) => text.text)).not.toContain("Hidden note");

      const featuresTexts =
        result.manifest.sections.find((section) => section.id === "features")?.texts.desktop ?? [];
      expect(featuresTexts.find((text) => text.text === "Built with care.")?.assignedFrom).toBe(
        "geometry",
      );

      const pageText = result.manifest.pageTexts.desktop?.find(
        (text) => text.text === "Page level note",
      );
      expect(pageText?.assignedFrom).toBe("page");
      expect(result.manifest.notes.join(" ")).toContain("Built with care.");

      expect(Object.keys(result.manifest.sections[0]?.screenshots ?? {})).toEqual([
        "desktop",
        "laptop",
        "tablet",
        "mobile",
      ]);
      expect(result.manifest.prototypeHash).toMatch(/^(sha256:)?[a-f0-9]{64}$/);
      expect(DesignManifestSchema.safeParse(result.manifest).success).toBe(true);
      expect(existsSync(join(outputDir, "home--desktop.png"))).toBe(true);
      expect(existsSync(join(outputDir, "home--desktop--hero.png"))).toBe(true);
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  }, 120_000);
});

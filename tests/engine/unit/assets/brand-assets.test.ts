import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { checkBrandAssets } from "../../../../scripts/check-brand-assets";
import { site } from "../../../../src/config/site";

const PUBLIC_DIR = join(__dirname, "../../../../public");

export const BRAND_ASSETS = [
  { file: "apple-touch-icon.png", width: 180, height: 180 },
  { file: "icon-192.png", width: 192, height: 192 },
  { file: "icon-512.png", width: 512, height: 512 },
  { file: "og.png", width: 1200, height: 630 },
] as const;

describe("brand assets", () => {
  it.each(BRAND_ASSETS)(
    "$file has the expected PNG dimensions",
    async ({ file, width, height }) => {
      const path = join(PUBLIC_DIR, file);
      const metadata = await sharp(path).metadata();
      const fileStat = await stat(path);

      expect(fileStat.size).toBeGreaterThan(0);
      expect(metadata.format).toBe("png");
      expect(metadata.width).toBe(width);
      expect(metadata.height).toBe(height);
    },
  );

  it("keeps the manually provided brand inputs", async () => {
    for (const file of ["favicon.ico", "favicon.svg", "og.png"]) {
      const fileStat = await stat(join(PUBLIC_DIR, file));
      expect(fileStat.size, file).toBeGreaterThan(0);
    }
  });

  it("passes the brand asset check for the committed public assets", async () => {
    expect(await checkBrandAssets()).toEqual([]);
  });

  it("reports every missing required brand asset", async () => {
    const publicDir = await mkdtemp(join(tmpdir(), "brand-assets-"));

    try {
      const issues = await checkBrandAssets({ publicDir });
      const report = issues.join("\n");

      expect(report).toContain("Missing public/favicon.ico");
      expect(report).toContain("Missing public/favicon.svg");
      expect(report).toContain("Missing public/og.png");
      expect(report).toContain("Run npm run generate:icons");
    } finally {
      await rm(publicDir, { recursive: true, force: true });
    }
  });

  it("site config points the social card at /og.png", () => {
    expect(site.ogImage.path).toBe("/og.png");
    expect(site.ogImage.width).toBe(1200);
    expect(site.ogImage.height).toBe(630);
  });

  it("site manifest references the installed icons", async () => {
    const manifest = await import("../../../../src/pages/site.webmanifest");
    const get = manifest.GET as unknown as () => Response;
    const response = get();
    const body = (await response.json()) as { icons: Array<{ src: string }> };
    const sources = body.icons.map((icon) => icon.src);

    expect(sources).toEqual(
      expect.arrayContaining([
        "/favicon.svg",
        "/apple-touch-icon.png",
        "/icon-192.png",
        "/icon-512.png",
      ]),
    );
  });
});

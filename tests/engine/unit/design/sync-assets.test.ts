import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { pageSectionIds, syncPrototypeAssets } from "../../../../scripts/design/sync-assets";

const roots: string[] = [];

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "sync-assets-"));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }
  return root;
}

async function writeImage(root: string, path: string, format: "jpeg" | "png"): Promise<void> {
  const absolute = join(root, path);
  await mkdir(dirname(absolute), { recursive: true });
  const pipeline = sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 200, g: 120, b: 80 } },
  });
  await (format === "png" ? pipeline.png() : pipeline.jpeg()).toFile(absolute);
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("syncPrototypeAssets", () => {
  it("maps folders and converts raster images to WebP", async () => {
    const root = await fixture({
      "prototype/assets/hero/video.mp4": "video",
      "prototype/assets/shared/logo.svg": "logo",
      "prototype/assets/top-level.svg": "top",
    });
    await writeImage(root, "prototype/assets/about-us-classes/class.jpg", "jpeg");
    await writeImage(root, "prototype/assets/unknown/extra.png", "png");

    const result = await syncPrototypeAssets({
      root,
      sectionIds: ["hero", "about-classes", "visit-details"],
    });

    expect(result.warnings).toEqual([]);
    expect(await readFile(join(root, "src/assets/hero/video.mp4"), "utf8")).toBe("video");
    expect(await exists(join(root, "src/assets/about-classes/class.webp"))).toBe(true);
    expect(await exists(join(root, "src/assets/about-classes/class.jpg"))).toBe(false);
    expect(await exists(join(root, "src/assets/shared/extra.webp"))).toBe(true);
    expect(await readFile(join(root, "src/assets/shared/logo.svg"), "utf8")).toBe("logo");
    expect(await readFile(join(root, "src/assets/shared/top-level.svg"), "utf8")).toBe("top");
    expect(result.copied).toEqual(
      expect.arrayContaining([
        "src/assets/hero/video.mp4",
        "src/assets/about-classes/class.webp",
        "src/assets/shared/extra.webp",
        "src/assets/shared/logo.svg",
      ]),
    );
  });

  it("keeps existing WebP assets and reports them as skipped", async () => {
    const root = await fixture({});
    await writeImage(root, "prototype/assets/hero/poster.jpg", "jpeg");
    await writeImage(root, "src/assets/hero/poster.webp", "png");

    const result = await syncPrototypeAssets({ root, sectionIds: ["hero"] });

    expect(await exists(join(root, "src/assets/hero/poster.webp"))).toBe(true);
    expect(await exists(join(root, "src/assets/hero/poster.jpg"))).toBe(false);
    expect(result.copied).toEqual([]);
    expect(result.skipped).toContain("src/assets/hero/poster.webp");
  });

  it("warns without failing when the prototype has no assets", async () => {
    const root = await fixture({ "page-spec.json": "{}" });

    const result = await syncPrototypeAssets({ root, sectionIds: [] });

    expect(result.copied).toEqual([]);
    expect(result.warnings.join(" ")).toContain("No prototype assets found");
  });
});

describe("pageSectionIds", () => {
  it("collects landing and institutional section ids", () => {
    const ids = pageSectionIds({
      content: {
        sections: [{ id: "hero" }, { id: "faq" }],
        pages: [{ sections: [{ id: "about-hero" }] }],
      },
    });

    expect(ids).toEqual(["hero", "faq", "about-hero"]);
  });

  it("returns an empty list for unknown specs", () => {
    expect(pageSectionIds(null)).toEqual([]);
    expect(pageSectionIds({ content: {} })).toEqual([]);
  });
});

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkMedia } from "../../../../scripts/checks/check-media";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function fixture(
  files: Record<string, string>,
  spec: { sanity?: boolean; video?: boolean } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "media-check-"));
  roots.push(root);

  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }

  const pageSpec = {
    integrations: spec.sanity ? { sanity: { media: { video: spec.video === true } } } : undefined,
  };
  await writeFile(join(root, "page-spec.json"), JSON.stringify(pageSpec), "utf8");
  return root;
}

describe("checkMedia", () => {
  it("accepts WebP sources, SVG vectors and source video", async () => {
    const root = await fixture(
      {
        "src/assets/hero/poster.webp": "image",
        "src/assets/shared/logo.svg": "logo",
        "src/assets/hero/loop.mp4": "video",
        "src/assets/sanity/hero/poster-1x.webp": "image",
      },
      { sanity: true },
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("warns about legacy raster sources without failing", async () => {
    const root = await fixture({
      "src/assets/hero/poster.jpg": "image",
      "src/assets/hero/extra.png": "image",
    });

    const result = await checkMedia({ root });

    expect(result.success).toBe(true);
    expect(result.warnings.join(" ")).toContain("legacy raster format");
  });

  it("rejects generated raster that is not WebP", async () => {
    const root = await fixture({ "src/assets/sanity/hero/poster.jpg": "image" }, { sanity: true });

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("must be WebP or MP4");
  });

  it("rejects generated SVG because vectors stay code-only", async () => {
    const root = await fixture({ "src/assets/sanity/shared/logo.svg": "logo" }, { sanity: true });

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("SVG stays code-only");
  });

  it("requires the video opt-in for generated video", async () => {
    const disabled = await fixture(
      { "src/assets/sanity/hero/loop.mp4": "video" },
      { sanity: true },
    );
    const disabledResult = await checkMedia({ root: disabled });
    expect(disabledResult.success).toBe(false);
    if (!disabledResult.success) {
      expect(disabledResult.errors.join(" ")).toContain("media.video");
    }

    const enabled = await fixture(
      { "src/assets/sanity/hero/loop.mp4": "video" },
      { sanity: true, video: true },
    );
    expect((await checkMedia({ root: enabled })).success).toBe(true);
  });

  it("rejects generated media without a Sanity integration", async () => {
    const root = await fixture({ "src/assets/sanity/hero/poster.webp": "image" });

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("without integrations.sanity");
  });

  it("rejects generated media under public/", async () => {
    const root = await fixture({ "public/media/hero.webp": "image" });

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("src/assets/sanity");
  });
});

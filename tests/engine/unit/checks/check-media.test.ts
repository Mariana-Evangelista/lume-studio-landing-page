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
  spec: { sanity?: boolean; video?: boolean; media?: unknown[] } = {},
  manifest?: unknown,
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "media-check-"));
  roots.push(root);

  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }

  if (manifest !== undefined) {
    await mkdir(join(root, "src", "images"), { recursive: true });
    await writeFile(
      join(root, "src", "images", "sanity-manifest.json"),
      JSON.stringify(manifest),
      "utf8",
    );
  }

  const pageSpec = {
    integrations: spec.sanity ? { sanity: { media: { video: spec.video === true } } } : undefined,
    media: spec.media ?? [],
  };
  await writeFile(join(root, "page-spec.json"), JSON.stringify(pageSpec), "utf8");
  return root;
}

function manifestEntry(file: string, alt = "Descriptive alt", kind = "image") {
  return {
    version: 1,
    slots: {
      "hero.poster": { file, alt, kind, width: 1200, height: 800 },
    },
  };
}

describe("checkMedia", () => {
  it("accepts source media and a matching managed manifest", async () => {
    const root = await fixture(
      {
        "src/assets/shared/logo.svg": "logo",
        "src/assets/hero/loop.mp4": "video",
        "src/assets/sanity/defaults/hero/poster.webp": "image",
        "src/assets/sanity/overrides/hero/poster.webp": "image",
      },
      { sanity: true },
      manifestEntry("hero/poster.webp"),
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("rejects raster sources outside sanity when Sanity is enabled", async () => {
    const root = await fixture(
      { "src/assets/hero/poster.webp": "image" },
      { sanity: true },
      manifestEntry("hero/poster.webp"),
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("managed raster belongs in src/assets/sanity");
    }
  });

  it("allows declared non-editable raster code assets", async () => {
    const root = await fixture(
      { "src/assets/hero/poster.webp": "image" },
      {
        sanity: true,
        media: [{ source: "src/assets/hero/poster.webp", editable: false }],
      },
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(true);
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

  it("rejects managed raster that is not WebP", async () => {
    const root = await fixture(
      { "src/assets/sanity/overrides/hero/poster.jpg": "image" },
      { sanity: true },
      manifestEntry("hero/poster.jpg"),
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("must be WebP or MP4");
  });

  it("rejects managed SVG because vectors stay code-only", async () => {
    const root = await fixture(
      { "src/assets/sanity/overrides/shared/logo.svg": "logo" },
      { sanity: true },
      manifestEntry("shared/logo.svg"),
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("must be WebP or MP4");
  });

  it("requires the video opt-in for managed video", async () => {
    const disabled = await fixture(
      { "src/assets/sanity/overrides/hero/loop.mp4": "video" },
      { sanity: true },
      manifestEntry("hero/loop.mp4", "Loop", "video"),
    );
    const disabledResult = await checkMedia({ root: disabled });
    expect(disabledResult.success).toBe(false);
    if (!disabledResult.success) {
      expect(disabledResult.errors.join(" ")).toContain("media.video");
    }

    const enabled = await fixture(
      { "src/assets/sanity/overrides/hero/loop.mp4": "video" },
      { sanity: true, video: true },
      manifestEntry("hero/loop.mp4", "Loop", "video"),
    );
    expect((await checkMedia({ root: enabled })).success).toBe(true);
  });

  it("rejects managed media without a Sanity integration", async () => {
    const root = await fixture({ "src/assets/sanity/overrides/hero/poster.webp": "image" });

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("without integrations.sanity");
  });

  it("rejects managed media under public/", async () => {
    const root = await fixture({ "public/media/hero.webp": "image" });

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("src/assets/sanity");
  });

  it("rejects an orphan managed file", async () => {
    const root = await fixture(
      {
        "src/assets/sanity/overrides/hero/poster.webp": "image",
        "src/assets/sanity/overrides/hero/extra.webp": "image",
      },
      { sanity: true },
      manifestEntry("hero/poster.webp"),
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("not referenced by the manifest");
  });

  it("rejects a manifest entry without a file", async () => {
    const root = await fixture({}, { sanity: true }, manifestEntry("hero/missing.webp"));

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("has no file");
  });

  it("rejects invalid alt values", async () => {
    const empty = await fixture(
      { "src/assets/sanity/overrides/hero/poster.webp": "image" },
      { sanity: true },
      manifestEntry("hero/poster.webp", ""),
    );
    const emptyResult = await checkMedia({ root: empty });
    expect(emptyResult.success).toBe(false);
    if (!emptyResult.success) {
      expect(emptyResult.errors.join(" ")).toContain("non-empty alt");
    }

    const html = await fixture(
      { "src/assets/sanity/overrides/hero/poster.webp": "image" },
      { sanity: true },
      manifestEntry("hero/poster.webp", "<b>Poster</b>"),
    );
    const htmlResult = await checkMedia({ root: html });
    expect(htmlResult.success).toBe(false);
    if (!htmlResult.success) {
      expect(htmlResult.errors.join(" ")).toContain("must not contain HTML");
    }
  });

  it("rejects an unknown manifest version", async () => {
    const root = await fixture(
      { "src/assets/sanity/overrides/hero/poster.webp": "image" },
      { sanity: true },
      { version: 2, slots: {} },
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("version: 1");
  });

  it("rejects a leftover staging directory", async () => {
    const root = await fixture(
      { "src/assets/.sanity-staging/hero/poster.webp": "image" },
      { sanity: true },
      manifestEntry("hero/poster.webp"),
    );

    const result = await checkMedia({ root });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.join(" ")).toContain("leftover promotion directory");
  });
});


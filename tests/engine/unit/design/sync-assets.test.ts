import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("syncPrototypeAssets", () => {
  it("maps prototype folders to section assets and shared media", async () => {
    const root = await fixture({
      "prototype/assets/hero/video.mp4": "video",
      "prototype/assets/about-us-classes/class.jpg": "class",
      "prototype/assets/shared/logo.svg": "logo",
      "prototype/assets/unknown/extra.png": "extra",
      "prototype/assets/top-level.svg": "top",
    });

    const result = await syncPrototypeAssets({
      root,
      sectionIds: ["hero", "about-classes", "visit-details"],
    });

    expect(result.warnings).toEqual([]);
    expect(await readFile(join(root, "src/assets/hero/video.mp4"), "utf8")).toBe("video");
    expect(await readFile(join(root, "src/assets/about-classes/class.jpg"), "utf8")).toBe("class");
    expect(await readFile(join(root, "src/assets/shared/logo.svg"), "utf8")).toBe("logo");
    expect(await readFile(join(root, "src/assets/shared/extra.png"), "utf8")).toBe("extra");
    expect(await readFile(join(root, "src/assets/shared/top-level.svg"), "utf8")).toBe("top");
    expect(result.copied).toEqual(
      expect.arrayContaining([
        "src/assets/hero/video.mp4",
        "src/assets/about-classes/class.jpg",
        "src/assets/shared/logo.svg",
      ]),
    );
  });

  it("keeps existing assets and reports them as skipped", async () => {
    const root = await fixture({
      "prototype/assets/hero/poster.jpg": "prototype",
      "src/assets/hero/poster.jpg": "authored",
    });

    const result = await syncPrototypeAssets({ root, sectionIds: ["hero"] });

    expect(await readFile(join(root, "src/assets/hero/poster.jpg"), "utf8")).toBe("authored");
    expect(result.copied).toEqual([]);
    expect(result.skipped).toContain("src/assets/hero/poster.jpg");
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

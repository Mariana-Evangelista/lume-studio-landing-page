import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { checkMediaManifest, promoteMedia } from "../../src/sanity/cli/media";

const REF = "image-abc123-1200x900-webp";
const ALT = "A small group class in the studio.";

function document(alt = ALT, ref = REF) {
  return [
    {
      pageId: "index",
      sectionId: "aboutClasses",
      content: {
        aboutClasses: {
          smallGroup: {
            image: { asset: { _ref: ref } },
            alt,
          },
        },
      },
    },
  ];
}

function documentWithFounder() {
  return [
    ...document(),
    {
      pageId: "index",
      sectionId: "aboutInstructors",
      content: {
        aboutInstructors: {
          founder: {
            image: { asset: { _ref: "image-def456-1000x1200-webp" } },
            alt: "Founder leading a class.",
          },
        },
      },
    },
  ];
}

async function root(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "sanity-media-"));
  await mkdir(join(path, "src", "images"), { recursive: true });
  return path;
}

async function imageBuffer(): Promise<Buffer> {
  return readFile(
    join(process.cwd(), "src/assets/sanity/defaults/index/about-classes/class-small-group.webp"),
  );
}

test.describe("sanity media promotion", () => {
  test("promotes a published slot into the committed manifest", async () => {
    const path = await root();
    const buffer = await imageBuffer();
    const result = await promoteMedia({
      root: path,
      client: { fetch: async () => document() },
      projectId: "project",
      dataset: "production",
      download: async () => buffer,
    });

    expect(result.changed).toBe(true);
    const entry = result.manifest.slots["aboutClasses.smallGroup"];
    expect(entry?.alt).toBe(ALT);
    expect(entry?.file).toBe("index/aboutClasses/smallGroup.webp");
    await expect(
      access(join(path, "src/assets/sanity/overrides/index/aboutClasses/smallGroup.webp")),
    ).resolves.toBe(undefined);
  });

  test("is idempotent and updates alt without downloading again", async () => {
    const path = await root();
    const buffer = await imageBuffer();
    let downloads = 0;
    const download = async () => {
      downloads += 1;
      return buffer;
    };

    await promoteMedia({
      root: path,
      client: { fetch: async () => document() },
      projectId: "project",
      dataset: "production",
      download,
    });
    expect(downloads).toBe(1);

    const second = await promoteMedia({
      root: path,
      client: { fetch: async () => document("Updated alt for the same image.") },
      projectId: "project",
      dataset: "production",
      download,
    });
    expect(downloads).toBe(1);
    expect(second.changed).toBe(true);
    expect(second.manifest.slots["aboutClasses.smallGroup"]?.alt).toBe(
      "Updated alt for the same image.",
    );
  });

  test("rejects a new image that keeps the previous alt", async () => {
    const path = await root();
    const buffer = await imageBuffer();
    await promoteMedia({
      root: path,
      client: { fetch: async () => document() },
      projectId: "project",
      dataset: "production",
      download: async () => buffer,
    });

    await expect(
      promoteMedia({
        root: path,
        client: { fetch: async () => document(ALT, "image-def456-1200x900-webp") },
        projectId: "project",
        dataset: "production",
        download: async () => buffer,
      }),
    ).rejects.toThrow("kept the previous alt");
  });

  test("deletes a removed slot and its file", async () => {
    const path = await root();
    const buffer = await imageBuffer();
    await promoteMedia({
      root: path,
      client: { fetch: async () => document() },
      projectId: "project",
      dataset: "production",
      download: async () => buffer,
    });

    const result = await promoteMedia({
      root: path,
      client: { fetch: async () => [{ pageId: "index", sectionId: "hero", content: {} }] },
      projectId: "project",
      dataset: "production",
      download: async () => buffer,
    });
    expect(Object.keys(result.manifest.slots)).toHaveLength(0);
    await expect(
      access(join(path, "src/assets/sanity/overrides/index/aboutClasses/smallGroup.webp")),
    ).rejects.toThrow();
  });

  test("keeps an unchanged slot when another slot is removed", async () => {
    const path = await root();
    const buffer = await imageBuffer();

    await promoteMedia({
      root: path,
      client: { fetch: async () => documentWithFounder() },
      projectId: "project",
      dataset: "production",
      download: async () => buffer,
    });

    await promoteMedia({
      root: path,
      client: { fetch: async () => document() },
      projectId: "project",
      dataset: "production",
      download: async () => buffer,
    });

    await expect(
      access(join(path, "src/assets/sanity/overrides/index/aboutClasses/smallGroup.webp")),
    ).resolves.toBe(undefined);
    await expect(
      access(join(path, "src/assets/sanity/overrides/index/aboutInstructors/founder.webp")),
    ).rejects.toThrow();
  });

  test("detects orphan and missing managed files", async () => {
    const path = await root();
    await mkdir(join(path, "src/assets/sanity/overrides/index/aboutClasses"), { recursive: true });
    await writeFile(
      join(path, "src/assets/sanity/overrides/index/aboutClasses/orphan.webp"),
      "image",
    );
    const orphan = await checkMediaManifest(path);
    expect(orphan.success).toBe(false);

    await rm(join(path, "src/assets/sanity/overrides/index/aboutClasses/orphan.webp"));
    await writeFile(
      join(path, "src/images/sanity-manifest.json"),
      JSON.stringify({
        version: 1,
        slots: {
          "aboutClasses.smallGroup": {
            file: "index/aboutClasses/smallGroup.webp",
            width: 1200,
            height: 900,
            alt: ALT,
            kind: "image",
            assetRef: REF,
            rev: REF,
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        },
      }),
    );
    const missing = await checkMediaManifest(path);
    expect(missing.success).toBe(false);
  });
});

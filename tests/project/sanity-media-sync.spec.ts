import { access, readdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { mediaRegistry } from "../../src/images/registry";

const root = process.cwd();

async function filesUnder(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await filesUnder(path)));
      continue;
    }
    files.push(path.slice(root.length + 1).replaceAll("\\", "/"));
  }
  return files;
}

test.describe("sanity media sync", () => {
  test("commits every raster default under the page and section scope", async () => {
    for (const slot of mediaRegistry) {
      expect(slot.sourcePath).toMatch(
        new RegExp(`^src/assets/sanity/defaults/${slot.pageId}/[^/]+/.+\\.webp$`),
      );
      await expect(access(join(root, slot.sourcePath))).resolves.toBe(undefined);
    }
  });

  test("keeps SVG and video outside the managed Sanity defaults", async () => {
    const managed = await filesUnder(join(root, "src/assets/sanity/defaults"));
    expect(managed.some((file) => /\.(svg|mp4)$/i.test(file))).toBe(false);

    await expect(access(join(root, "src/assets/shared/logo.svg"))).resolves.toBe(undefined);
    await expect(access(join(root, "src/assets/visit-details/map.svg"))).resolves.toBe(undefined);
    await expect(access(join(root, "src/assets/hero/hero-presentation-video.mp4"))).resolves.toBe(
      undefined,
    );
  });

  test("leaves no managed raster in the section folders", async () => {
    for (const section of ["about-classes", "about-instructors", "about-introduction"]) {
      await expect(access(join(root, "src/assets", section))).rejects.toThrow();
    }
  });
});

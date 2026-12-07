import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { ImageMetadata } from "astro";
import { withDevImageRevision } from "../../src/images/dev-image";

const source: ImageMetadata = {
  src: "/@fs/C:/site/src/assets/sanity/overrides/index/aboutClasses/smallGroup.webp?origWidth=1280&origHeight=853&origFormat=webp",
  width: 1280,
  height: 853,
  format: "webp",
};

test.describe("development image cache busting", () => {
  test("adds the promoted revision to a source that already has a query", () => {
    const result = withDevImageRevision(source, "image-abc-1280x853-jpg", true);

    expect(result.src).toBe(`${source.src}&v=image-abc-1280x853-jpg`);
  });

  test("adds a query when the source has none", () => {
    const result = withDevImageRevision({ ...source, src: "/image.webp" }, "rev", true);

    expect(result.src).toBe("/image.webp?v=rev");
  });

  test("leaves production and missing revisions untouched", () => {
    expect(withDevImageRevision(source, "rev", false)).toBe(source);
    expect(withDevImageRevision(source, undefined, true)).toBe(source);
  });

  test("encodes the revision", () => {
    const result = withDevImageRevision({ ...source, src: "/image.webp" }, "a b/c", true);

    expect(result.src).toBe("/image.webp?v=a%20b%2Fc");
  });
});

test.describe("development image cache wiring", () => {
  test("SiteImage applies the promoted revision in development", async () => {
    const component = await readFile(
      join(process.cwd(), "src/components/ui/SiteImage.astro"),
      "utf8",
    );

    expect(component).toContain("withDevImageRevision");
    expect(component).toContain("import.meta.env.DEV");
  });

  test("the dev image endpoint disables caching", async () => {
    const config = await readFile(join(process.cwd(), "astro.config.mjs"), "utf8");

    expect(config).toContain("dev-image-cache");
    expect(config).toContain("no-store");
  });
});

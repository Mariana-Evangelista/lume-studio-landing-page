import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { PageSpecV2 } from "../../../src/engine/schemas";
import { validateSpecContent } from "../../../src/engine/validators/spec-content";
import single from "../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function setup(copy: unknown, withNotFoundPage = false) {
  const root = await mkdtemp(join(tmpdir(), "spec-content-"));
  await mkdir(join(root, "prototype"), { recursive: true });
  await writeFile(join(root, "prototype", "copy.json"), JSON.stringify(copy));
  if (withNotFoundPage) {
    await mkdir(join(root, "src", "pages"), { recursive: true });
    await writeFile(join(root, "src", "pages", "404.astro"), "<main />\n");
  }
  return root;
}

describe("validateSpecContent", () => {
  it("accepts copy with visible text for every copy key", async () => {
    const root = await setup({
      pages: {
        index: {
          hero: { headline: "A visible headline" },
          features: { items: ["One", "Two"] },
        },
      },
    });

    try {
      expect(validateSpecContent(clone(single) as unknown as PageSpecV2, root)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects copy entries that only contain guidance", async () => {
    const root = await setup({
      pages: {
        index: {
          hero: { headline: "A visible headline" },
          features: { guidance: "Describe the feature cards." },
        },
      },
    });

    try {
      const issues = validateSpecContent(clone(single) as unknown as PageSpecV2, root);
      expect(issues).toEqual([
        {
          path: "sections.features.copyKey",
          message: 'Copy key "features" contains no visible copy.',
        },
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires notFound content when the template ships a 404 page", async () => {
    const root = await setup(
      {
        pages: {
          index: {
            hero: { headline: "A visible headline" },
            features: { items: ["One"] },
          },
        },
      },
      true,
    );

    try {
      const issues = validateSpecContent(clone(single) as unknown as PageSpecV2, root);
      expect(issues).toEqual([
        {
          path: "notFound",
          message: "The template has src/pages/404.astro but the PageSpec has no notFound content.",
        },
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

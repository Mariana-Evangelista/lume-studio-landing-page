import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanCode, scanSeo } from "../../../src/mastra/workflows/steps/gate-utils";
import type { PageSpec } from "../../../src/engine/schemas";

const spec = { seo: {} } as unknown as PageSpec;

const page = (body: string) => `<!doctype html>
<html lang="en">
  <head>
    <title>Test page</title>
    <meta name="description" content="Test description">
    <meta property="og:title" content="Test page">
    <meta property="og:description" content="Test description">
    <meta name="twitter:card" content="summary_large_image">
  </head>
  <body>
    <main>
      <h1>Test page</h1>
      ${body}
    </main>
  </body>
</html>`;

describe("scanSeo image alt rule", () => {
  let worktree: string;

  beforeEach(async () => {
    worktree = await mkdtemp(join(tmpdir(), "gate-utils-"));
    await mkdir(join(worktree, "dist"), { recursive: true });
  });

  afterEach(async () => {
    await rm(worktree, { recursive: true, force: true });
  });

  const render = (body: string) => writeFile(join(worktree, "dist", "index.html"), page(body));

  it("flags an image with no alt attribute", async () => {
    await render('<img src="/logo.svg">');

    await expect(scanSeo(worktree, spec)).resolves.toEqual([
      {
        file: "dist/index.html",
        rule: "seo-img-alt-missing",
        line: 13,
        snippet: 'Image "/logo.svg" has no alt attribute (use alt="" for decorative images)',
      },
    ]);
  });

  it("accepts an empty alt as a decorative image", async () => {
    await render('<img src="/logo.svg" alt="">');

    await expect(scanSeo(worktree, spec)).resolves.toEqual([]);
  });

  it("accepts an informative alt", async () => {
    await render('<img src="/logo.svg" alt="ME Anagram Logo">');

    await expect(scanSeo(worktree, spec)).resolves.toEqual([]);
  });

  it("checks every page declared in content.pages", async () => {
    await mkdir(join(worktree, "dist", "about"), { recursive: true });
    await render('<img src="/logo.svg" alt="">');
    await writeFile(
      join(worktree, "dist", "about", "index.html"),
      page('<img src="/logo.svg" alt="">'),
    );

    const multiPageSpec = {
      seo: { title: "Test page", description: "Test description" },
      content: {
        sections: [],
        pages: [
          {
            path: "/",
            seo: { title: "Test page", description: "Test description" },
          },
          {
            path: "/about/",
            seo: { title: "Test page", description: "Test description" },
          },
        ],
      },
    } as unknown as PageSpec;

    await expect(scanSeo(worktree, multiPageSpec)).resolves.toEqual([]);
  });
});

describe("scanCode product scope", () => {
  let worktree: string;

  beforeEach(async () => {
    worktree = await mkdtemp(join(tmpdir(), "gate-utils-scan-"));
    await mkdir(join(worktree, "src", "components", "hero"), { recursive: true });
    await mkdir(join(worktree, "src", "engine"), { recursive: true });
  });

  afterEach(async () => {
    await rm(worktree, { recursive: true, force: true });
  });

  it("ignores tooling imports and flags forbidden product imports", async () => {
    await writeFile(
      join(worktree, "src", "engine", "engine.ts"),
      'import { z } from "zod";\nexport const schema = z.string();\n',
    );
    await writeFile(
      join(worktree, "src", "components", "hero", "Hero.astro"),
      '---\nimport $ from "jquery";\n---\n<div>Hero</div>\n',
    );

    const violations = await scanCode(worktree, ["astro"]);

    expect(violations).toEqual([
      {
        file: "src/components/hero/Hero.astro",
        rule: "unapproved-library",
        line: 2,
        snippet: "jquery",
      },
    ]);
  });

  it("flags runtime prototype references in product code", async () => {
    await writeFile(
      join(worktree, "src", "components", "hero", "Hero.astro"),
      '---\nimport logo from "../../prototype/assets/logo.svg";\n---\n<img src={logo} alt="Logo" />\n',
    );

    const violations = await scanCode(worktree, ["astro"]);

    expect(violations).toEqual([
      {
        file: "src/components/hero/Hero.astro",
        rule: "prototype-runtime-reference",
        line: 2,
        snippet: 'from "../../prototype/',
      },
    ]);
  });

  it("flags prototype asset globs in shared media modules", async () => {
    await mkdir(join(worktree, "src", "assets", "shared"), { recursive: true });
    await writeFile(
      join(worktree, "src", "assets", "shared", "media.ts"),
      'const modules = import.meta.glob("../../../prototype/assets/**/*.jpg");\n',
    );

    const violations = await scanCode(worktree, ["astro"]);

    expect(violations).toEqual([
      {
        file: "src/assets/shared/media.ts",
        rule: "prototype-runtime-reference",
        line: 1,
        snippet: 'glob("../../../prototype/',
      },
    ]);
  });

  it("ignores generated CSS imports and test tooling imports", async () => {
    await mkdir(join(worktree, "src", "styles"), { recursive: true });
    await mkdir(join(worktree, "tests", "project", "visual"), { recursive: true });
    await writeFile(join(worktree, "src", "styles", "global.css"), '@import "tailwindcss";\n');
    await writeFile(
      join(worktree, "tests", "project", "visual", "homepage.spec.ts"),
      'import { test } from "@playwright/test";\ntest("home", () => {});\n',
    );

    const violations = await scanCode(worktree, ["astro"]);

    expect(violations).toEqual([]);
  });
});

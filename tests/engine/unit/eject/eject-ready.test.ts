import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkEjectReady,
  type EjectReadyResult,
} from "../../../../src/engine/eject/eject-ready";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) =>
      rm(root, { recursive: true, force: true, maxRetries: 3 }),
    ),
  );
});

const CLEAN_FILES: Record<string, string> = {
  "package.json": JSON.stringify({
    name: "fixture-site",
    scripts: {
      dev: "astro dev",
      build: "astro build",
      "test:e2e": "playwright test",
    },
  }),
  "astro.config.mjs":
    'import { defineConfig } from "astro/config";\nexport default defineConfig({});\n',
  "playwright.config.ts":
    'import { defineConfig } from "@playwright/test";\nexport default defineConfig({ testDir: "./tests/project" });\n',
  "tailwind.config.mjs": "export default { content: ['./src/**/*.astro'] };\n",
  "eslint.config.mjs": 'export default [{ ignores: ["dist/**"] }];\n',
  "src/pages/index.astro":
    '---\nimport { site } from "../config/site";\n---\n<html lang={site.language}></html>\n',
  "src/config/site.ts": 'export const site = { language: "en" };\n',
  "src/components/Hero.astro": "---\n---\n<section>Hero</section>\n",
  "tests/project/home.spec.ts":
    'import { test } from "@playwright/test";\nimport { stabilize } from "../../utils/stabilize";\ntest("home", async () => stabilize());\n',
  "tests/utils/stabilize.ts": "export const stabilize = (): void => undefined;\n",
};

async function fixture(files: Record<string, string> = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "eject-ready-"));
  roots.push(root);

  for (const [path, content] of Object.entries({ ...CLEAN_FILES, ...files })) {
    const absolute = join(root, path);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }

  return root;
}

function codes(result: EjectReadyResult): string[] {
  return result.success ? [] : result.violations.map((violation) => violation.code);
}

describe("checkEjectReady", () => {
  it("passes for a product-only surface", async () => {
    const root = await fixture();
    const result = await checkEjectReady({ root });

    expect(result.success).toBe(true);
    expect(result.scanned.length).toBeGreaterThan(0);
  });

  it("ignores workflow files at the repository root before the eject", async () => {
    const root = await fixture({
      "package.json": JSON.stringify({
        name: "fixture-site",
        scripts: {
          build: "astro build",
          "engine:run": "tsx scripts/run-workflow.ts",
          "test:unit": "vitest run",
        },
        dependencies: { "@mastra/core": "^1.0.0", zod: "^4.0.0" },
      }),
      "src/engine/registry.ts": "export const registry = {};\n",
      "scripts/run-workflow.ts": "export {};\n",
    });

    const result = await checkEjectReady({ root });
    expect(result.success).toBe(true);
  });

  it("fails when product code imports src/engine", async () => {
    const root = await fixture({
      "src/components/Hero.astro":
        '---\nimport { registry } from "../engine/registry";\n---\n<section>{registry}</section>\n',
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("workflow_path_import");
  });

  it("fails when product code imports page-spec", async () => {
    const root = await fixture({
      "src/config/site.ts": 'import spec from "../../page-spec.json";\nexport const site = spec;\n',
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("page_spec_import");
  });

  it("fails when product code imports a workflow-only package", async () => {
    const root = await fixture({
      "src/config/site.ts": 'import { z } from "zod";\nexport const site = z;\n',
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("workflow_package_import");
  });

  it("fails when product code imports prototype assets", async () => {
    const root = await fixture({
      "src/pages/index.astro":
        '---\nimport copy from "../../prototype/copy.json";\n---\n<html>{copy}</html>\n',
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("workflow_path_import");
  });

  it("fails when product tests import tests/engine", async () => {
    const root = await fixture({
      "tests/project/home.spec.ts":
        'import { test } from "@playwright/test";\nimport { helper } from "../engine/helpers";\ntest("home", async () => helper());\n',
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("workflow_path_import");
  });

  it("fails when a product script calls a workflow script", async () => {
    const root = await fixture({
      "package.json": JSON.stringify({
        name: "fixture-site",
        scripts: { build: "tsx scripts/run-workflow.ts" },
      }),
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("workflow_script");
  });

  it("fails when Playwright references workflow engine tests", async () => {
    const root = await fixture({
      "playwright.config.ts":
        'import { defineConfig } from "@playwright/test";\nexport default defineConfig({ testIgnore: ["**/tests/engine/**"] });\n',
    });

    const result = await checkEjectReady({ root });
    expect(codes(result)).toContain("workflow_test_reference");
  });
});

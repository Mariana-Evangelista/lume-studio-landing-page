import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { eject } from "../../../../src/engine/eject/eject";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true, maxRetries: 3 })),
  );
});

const PACKAGE_JSON = {
  name: "fixture-site",
  version: "1.0.0",
  type: "module",
  scripts: {
    dev: "astro dev",
    build: "astro build",
    "test:e2e": "playwright test",
    "test:unit": "vitest run",
    format:
      'prettier --write "src/**/*.ts" "docs/**/*.md" "AGENTS.md" "README.md" "package.json"',
    "engine:run": "tsx scripts/run-workflow.ts",
    "engine:finalize": "tsx scripts/finalize.ts",
    "engine:eject": "tsx scripts/eject.ts",
    "check:brand-assets": "tsx scripts/check-brand-assets.ts",
    "generate:icons": "tsx scripts/generate-icons.ts",
  },
  dependencies: {
    astro: "^7.4.2",
    react: "^19.3.1",
    "@mastra/core": "^1.79.0",
    zod: "^4.6.7",
  },
  devDependencies: {
    typescript: "^6.0.3",
    vitest: "^5.0.5",
    "@types/better-sqlite3": "^9.6.0",
  },
  allowScripts: { "better-sqlite3@13.0.3": true },
};

const PACKAGE_LOCK = {
  name: "fixture-site",
  lockfileVersion: 3,
  packages: {
    "": {
      name: "fixture-site",
      dependencies: {
        astro: "^7.4.2",
        react: "^19.3.1",
        "@mastra/core": "^1.79.0",
        zod: "^4.6.7",
      },
      devDependencies: { vitest: "^5.0.5" },
    },
    "node_modules/astro": { version: "7.4.2" },
    "node_modules/react": { version: "19.3.1" },
    "node_modules/@mastra/core": {
      version: "1.79.0",
      dependencies: { "@mastra/loggers": "^1.3.9" },
    },
    "node_modules/@mastra/core/node_modules/get-tsconfig": { version: "4.0.0" },
    "node_modules/@mastra/loggers": { version: "1.3.9" },
    "node_modules/zod": { version: "4.6.7" },
    "node_modules/vitest": { version: "5.0.5" },
  },
};

const WORKFLOW_FILES = [
  "page-spec.json",
  "page-spec.schema.json",
  "prototype/index.html",
  "src/engine/registry.ts",
  "src/mastra/index.ts",
  "openspec/config.yaml",
  ".workflow/task.json",
  "data/mastra.db",
  "worktrees/w/file.txt",
  ".mastra/run.json",
  "dist/index.html",
  "playwright-report/index.html",
  "test-results/.last-run.json",
  ".vercel/output/config.json",
  ".vscode/settings.json",
  "AGENTS.md",
  "opencode.json",
  ".env.example",
  "scripts/design/verify.ts",
  "scripts/checks/check-security.ts",
  "scripts/smokes/smoke-acp.ts",
  "scripts/page-spec/generate.ts",
  "scripts/cleanup-failed-run.ts",
  "scripts/plan-workflow.ts",
  "scripts/production-setup.ts",
  "scripts/generate-icons.ts",
  "scripts/check-brand-assets.ts",
  "scripts/run-workflow.ts",
  "tests/engine/unit/schema.test.ts",
  "tests/setup.ts",
  "vitest.config.ts",
  "vitest.integration.config.ts",
  ".opencode/agents/spec-planner.md",
  ".opencode/skills/thing/SKILL.md",
  "docs/eject.md",
  "docs/page-spec-generator.md",
  "rules.example.md",
  "rules.md",
];

const PRODUCT_FILES = [
  "src/pages/index.astro",
  "src/components/Hero.astro",
  "src/config/site.ts",
  "src/styles/global.css",
  "src/static-data/site-content.ts",
  "src/i18n/locales.ts",
  "public/favicon.svg",
  "public/_headers",
  "tests/project/e2e/home.spec.ts",
  "tests/project/visual/home.spec.ts",
  "tests/project/visual/home.spec.ts-snapshots/home-desktop-win32.png",
  "tests/utils/stability.ts",
  "astro.config.mjs",
  "playwright.config.ts",
  "tsconfig.json",
];

async function write(root: string, path: string, content: string): Promise<void> {
  const absolute = join(root, path);
  await mkdir(dirname(absolute), { recursive: true });
  await writeFile(absolute, content, "utf8");
}

async function createFixture(overrides: Record<string, string> = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "eject-fixture-"));
  roots.push(root);

  const files: Record<string, string> = {
    "package.json": `${JSON.stringify(PACKAGE_JSON, null, 2)}\n`,
    "package-lock.json": `${JSON.stringify(PACKAGE_LOCK, null, 2)}\n`,
    "README.md": "# AI Landing Page Engine\n\nRun `npm run engine:run`.\n",
    ".gitignore": "dist/\n.mastra/\ndata/\nworktrees/\n.opencode/*\n.vscode/\nnode_modules/\n",
    ".prettierignore": "prototype/\n.workflow/\nworktrees/\nopenspec/\ndata/\nnode_modules/\n.opencode/\n",
    ".github/workflows/ci.yml":
      "steps:\n  - run: npm ci\n  - run: npm run test:unit\n  - run: npm run test:integration\n  - run: npm run test:e2e\n",
    ".github/workflows/deploy.yml":
      "steps:\n  - run: npm ci\n  - run: npm run test:unit\n  - run: npm run test:integration\n  - run: npm run build\n",
    "eslint.config.mjs":
      'export default [{ ignores: ["dist/**", ".mastra/**", ".agents/**", ".opencode/**", "data/**", "worktrees/**", ".vscode/**", "node_modules/**"] }];\n',
    "playwright.config.ts":
      'import { defineConfig } from "@playwright/test";\nexport default defineConfig({ testDir: "./tests/project" });\n',
    "astro.config.mjs":
      'import { defineConfig } from "astro/config";\nexport default defineConfig({});\n',
    "tsconfig.json":
      '{ "extends": "astro/tsconfigs/strict", "include": ["**/*"], "exclude": ["dist", "worktrees", "prototype", "data", ".mastra", ".workflow", "test-results"] }\n',
    "src/pages/index.astro": "---\n---\n<html></html>\n",
    "src/components/Hero.astro": "---\n---\n<section>Hero</section>\n",
    "src/config/site.ts": 'export const site = { name: "Fixture" };\n',
    "src/styles/global.css": '@import "tailwindcss";\n',
    "src/static-data/site-content.ts": "export const siteContent = { hero: {} };\n",
    "src/i18n/locales.ts": 'export const locales = ["en"];\n',
    "public/favicon.svg": "<svg></svg>\n",
    "public/_headers": "/*\n  X-Frame-Options: DENY\n",
    "tests/project/e2e/home.spec.ts":
      'import { test } from "@playwright/test";\ntest("home", async () => undefined);\n',
    "tests/project/visual/home.spec.ts":
      'import { test } from "@playwright/test";\ntest("home visual @visual", async () => undefined);\n',
    "tests/project/visual/home.spec.ts-snapshots/home-desktop-win32.png": "png\n",
    "tests/utils/stability.ts": "export const stabilize = (): void => undefined;\n",
  };

  for (const path of WORKFLOW_FILES) {
    files[path] = "workflow\n";
  }

  for (const path of PRODUCT_FILES) {
    files[path] ??= "product\n";
  }

  for (const [path, content] of Object.entries({ ...files, ...overrides })) {
    await write(root, path, content);
  }

  return root;
}

async function snapshot(root: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {};

  async function walk(dir: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const absolute = join(dir, entry.name);
      const path = relative(root, absolute).split(sep).join("/");
      if (entry.isDirectory()) {
        await walk(absolute);
      } else {
        result[path] = await readFile(absolute, "utf8");
      }
    }
  }

  await walk(root);
  return result;
}

function exists(root: string, path: string): boolean {
  return existsSync(join(root, path));
}

describe("engine eject", () => {
  it("dry-run reports the plan without changing anything", async () => {
    const root = await createFixture();
    const before = await snapshot(root);

    const result = await eject({
      root,
      dryRun: true,
      log: () => undefined,
    });

    expect(result.applied).toBe(false);
    expect(result.removed).toEqual([]);
    expect(result.rewritten).toEqual([]);
    expect(result.plan.remove).toContain("page-spec.json");
    expect(result.plan.remove).toContain("src/engine");
    expect(result.plan.remove).toContain("src/mastra");
    expect(result.plan.remove).toContain("openspec");
    expect(result.plan.remove).toContain("docs");
    expect(result.plan.remove).toContain(".vercel");
    expect(result.plan.remove).toContain("scripts/cleanup-failed-run.ts");
    expect(result.plan.remove).toContain("scripts/plan-workflow.ts");
    expect(result.plan.remove).toContain("scripts/production-setup.ts");
    expect(result.plan.remove).toContain("AGENTS.md");
    expect(result.plan.remove).toContain("opencode.json");
    expect(result.plan.remove).toContain(".vscode");
    expect(result.plan.remove).toContain(".env.example");
    expect(result.plan.remove).toContain("scripts/generate-icons.ts");
    expect(result.plan.remove).toContain("scripts/check-brand-assets.ts");
    expect(result.plan.rewrites.map((rewrite) => rewrite.path)).toEqual(
      expect.arrayContaining([
        "package.json",
        "package-lock.json",
        "README.md",
        ".gitignore",
        ".prettierignore",
        "tsconfig.json",
        ".github/workflows/ci.yml",
        ".github/workflows/deploy.yml",
        "eslint.config.mjs",
      ]),
    );
    expect(result.plan.features.i18n).toBe(true);
    expect(await snapshot(root)).toEqual(before);
  });

  it("requires confirmation for a real eject", async () => {
    const root = await createFixture();

    await expect(eject({ root })).rejects.toThrow(/confirmation/i);
    expect(exists(root, "page-spec.json")).toBe(true);
    expect(exists(root, "src/engine/registry.ts")).toBe(true);
  });

  it("aborts when product code still imports workflow modules", async () => {
    const root = await createFixture({
      "src/components/Hero.astro":
        '---\nimport { registry } from "../engine/registry";\n---\n<section>{registry}</section>\n',
    });

    await expect(eject({ root, confirm: true })).rejects.toThrow(/still depends on the workflow/i);
    expect(exists(root, "page-spec.json")).toBe(true);
    expect(exists(root, "src/engine/registry.ts")).toBe(true);
  });

  it("removes workflow files and keeps the product surface", async () => {
    const root = await createFixture();
    const result = await eject({
      root,
      confirm: true,
      log: () => undefined,
    });

    expect(result.applied).toBe(true);

    for (const path of WORKFLOW_FILES) {
      expect(exists(root, path), path).toBe(false);
    }
    expect(exists(root, "docs")).toBe(false);
    expect(exists(root, ".vercel")).toBe(false);
    expect(exists(root, ".opencode")).toBe(false);
    expect(exists(root, ".vscode")).toBe(false);
    expect(exists(root, "AGENTS.md")).toBe(false);
    expect(exists(root, "opencode.json")).toBe(false);
    expect(exists(root, ".env.example")).toBe(false);
    expect(exists(root, ".mastra")).toBe(false);
    expect(exists(root, "data")).toBe(false);
    expect(exists(root, "worktrees")).toBe(false);
    expect(exists(root, "dist")).toBe(false);

    for (const path of [
      "src/pages/index.astro",
      "src/components/Hero.astro",
      "src/config/site.ts",
      "src/styles/global.css",
      "src/static-data/site-content.ts",
      "src/i18n/locales.ts",
      "public/favicon.svg",
      "public/_headers",
      "tests/project/e2e/home.spec.ts",
      "tests/project/visual/home.spec.ts",
      "tests/project/visual/home.spec.ts-snapshots/home-desktop-win32.png",
      "tests/utils/stability.ts",
      "astro.config.mjs",
      "playwright.config.ts",
      "tsconfig.json",
    ]) {
      expect(exists(root, path), path).toBe(true);
    }
  });

  it("rewrites package.json and the lockfile for product-only operation", async () => {
    const root = await createFixture();
    await eject({ root, confirm: true, log: () => undefined });

    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      allowScripts?: Record<string, boolean>;
    };

    expect(Object.keys(pkg.scripts).sort()).toEqual(["build", "dev", "format", "test:e2e"]);
    expect(pkg.scripts.format).toBe(
      'prettier --write "src/**/*.ts" "README.md" "package.json"',
    );
    expect(pkg.dependencies).toEqual({
      astro: "^7.4.2",
      react: "^19.3.1",
    });
    expect(pkg.devDependencies).toEqual({ typescript: "^6.0.3" });
    expect(pkg.allowScripts).toBeUndefined();

    const lock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8")) as {
      packages: Record<
        string,
        { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
      >;
    };

    expect(Object.keys(lock.packages)).not.toEqual(
      expect.arrayContaining(["node_modules/@mastra/core", "node_modules/zod"]),
    );
    expect(Object.keys(lock.packages).some((path) => path.includes("@mastra"))).toBe(false);
    expect(lock.packages["node_modules/astro"]).toBeDefined();
    expect(lock.packages[""].dependencies).toEqual({
      astro: "^7.4.2",
      react: "^19.3.1",
    });
  });

  it("removes agent files and cleans the product configuration", async () => {
    const root = await createFixture();
    await eject({ root, confirm: true, log: () => undefined });

    expect(exists(root, "AGENTS.md")).toBe(false);
    expect(exists(root, "opencode.json")).toBe(false);
    expect(exists(root, ".env.example")).toBe(false);

    const readme = await readFile(join(root, "README.md"), "utf8");
    expect(readme).toContain("# fixture-site");
    expect(readme).not.toMatch(/PageSpec|engine:run|prototype/i);

    const gitignore = await readFile(join(root, ".gitignore"), "utf8");
    expect(gitignore).toContain("node_modules/");
    expect(gitignore).toContain("AGENTS.md");
    expect(gitignore).not.toMatch(/worktrees|\.mastra|\.opencode|\.vscode|data\//);

    const prettierIgnore = await readFile(join(root, ".prettierignore"), "utf8");
    expect(prettierIgnore).toContain("node_modules/");
    expect(prettierIgnore).not.toMatch(/prototype|worktrees|openspec|\.opencode|\.workflow/);

    const tsconfig = JSON.parse(await readFile(join(root, "tsconfig.json"), "utf8")) as {
      exclude: string[];
    };
    expect(tsconfig.exclude).toEqual(["dist", "test-results"]);

    for (const workflow of ["ci.yml", "deploy.yml"]) {
      const content = await readFile(join(root, ".github", "workflows", workflow), "utf8");
      expect(content).not.toMatch(/test:unit|test:integration/);
    }
    const deploy = await readFile(join(root, ".github", "workflows", "deploy.yml"), "utf8");
    expect(deploy).toContain("npm run build");

    const eslint = await readFile(join(root, "eslint.config.mjs"), "utf8");
    expect(eslint).toContain('"dist/**"');
    expect(eslint).not.toMatch(/\.mastra|\.agents|\.opencode|worktrees|\.vscode|data/);
  });

  it("documents the post-eject studio, publishing and production workflow", async () => {
    const root = await createFixture({
      "package.json": `${JSON.stringify(
        {
          ...PACKAGE_JSON,
          scripts: {
            ...PACKAGE_JSON.scripts,
            "sanity:media": "tsx src/sanity/cli/media.ts",
            "sanity:content:pull": "tsx src/sanity/cli/content.ts",
            "sanity:seed:production": "tsx src/sanity/cli/seed.ts",
          },
        },
        null,
        2,
      )}\n`,
      "src/sanity/client.ts": "export const client = null;\n",
      "sanity.config.ts": "export default {};\n",
    });

    await eject({ root, confirm: true, log: () => undefined });

    const readme = await readFile(join(root, "README.md"), "utf8");
    for (const entry of [
      "/admin",
      "/preview",
      "sanity:content:pull",
      "sanity:seed:production",
      "sanity:media",
      "DEPLOY_ENABLED",
      "SANITY_PREVIEW_SECRET",
    ]) {
      expect(readme).toContain(entry);
    }
  });

  it("keeps i18n and Sanity only when the site uses them", async () => {
    const without = await createFixture({
      "package.json": `${JSON.stringify(
        { ...PACKAGE_JSON, dependencies: { astro: "^7.4.2" } },
        null,
        2,
      )}\n`,
    });
    await rm(join(without, "src", "i18n"), { recursive: true, force: true });

    const planWithout = (await eject({ root: without, dryRun: true, log: () => undefined })).plan;
    expect(planWithout.features.i18n).toBe(false);
    expect(planWithout.features.sanity).toBe(false);

    const withSanity = await createFixture({
      "package.json": `${JSON.stringify(
        {
          ...PACKAGE_JSON,
          dependencies: { ...PACKAGE_JSON.dependencies, "@sanity/client": "^7.0.0" },
        },
        null,
        2,
      )}\n`,
      "src/sanity/client.ts": "export const client = null;\n",
      "sanity.config.ts": "export default {};\n",
    });

    await eject({ root: withSanity, confirm: true, log: () => undefined });

    expect(exists(withSanity, "src/i18n/locales.ts")).toBe(true);
    expect(exists(withSanity, "src/sanity/client.ts")).toBe(true);
    expect(exists(withSanity, "sanity.config.ts")).toBe(true);
    expect(exists(withSanity, ".env.example")).toBe(false);
  });
});

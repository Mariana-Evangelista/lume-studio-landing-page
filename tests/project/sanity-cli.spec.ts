import { access, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const root = process.cwd();
const cliRoot = join(root, "src", "sanity", "cli");

const CLI_FILES = [
  "env.ts",
  "client.ts",
  "manifest.ts",
  "media-url.ts",
  "media.ts",
  "media-pull.ts",
  "media-check.ts",
  "seed.ts",
  "copy.ts",
  "copy-pull.ts",
  "copy-check.ts",
  "content.ts",
  "content-pull.ts",
  "content-check.ts",
  "assets.ts",
  "assets-orphans.ts",
  "assets-prune.ts",
];

const AUTO_CLI_FILES = ["publish-test.ts", "deploy-status.ts", "baseline-check.ts"];

const SANITY_SCRIPTS = [
  "sanity:seed",
  "sanity:seed:reset",
  "sanity:seed:production",
  "sanity:seed:production:reset",
  "sanity:media",
  "sanity:media:check",
  "sanity:copy:pull",
  "sanity:copy:check",
  "sanity:content:pull",
  "sanity:content:check",
  "sanity:assets:orphans",
  "sanity:assets:prune",
];

const AUTO_SCRIPTS = ["sanity:publish:test", "sanity:deploy:status", "sanity:baseline:check"];

const FORBIDDEN_IMPORTS = [
  "/engine/",
  "/mastra/",
  "/scripts/",
  "page-spec",
  "/prototype/",
  ".workflow",
  "openspec",
];

function importedModules(source: string): string[] {
  return [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1] ?? "");
}

type Spec = {
  integrations?: { sanity?: { publish?: { mode?: string } } };
};

async function spec(): Promise<Spec> {
  return JSON.parse(await readFile(join(root, "page-spec.json"), "utf8")) as Spec;
}

async function packageScripts(): Promise<Record<string, string>> {
  const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
  };
  return packageJson.scripts ?? {};
}

async function cliFiles(): Promise<string[]> {
  return readdir(cliRoot);
}

function scriptFile(command: string): string | undefined {
  return command.match(/src\/sanity\/cli\/[\w-]+\.ts/)?.[0];
}

test.describe("sanity product CLI", () => {
  test("ships every required CLI module", async () => {
    const files = await cliFiles();
    for (const file of CLI_FILES) {
      expect(files).toContain(file);
    }
  });

  test("ships the auto publish modules", async () => {
    const value = await spec();
    const auto = value.integrations?.sanity?.publish?.mode === "auto";
    const files = await cliFiles();

    if (auto) {
      for (const file of AUTO_CLI_FILES) {
        expect(files).toContain(file);
      }
    }
  });

  test("points every promotion script at an existing CLI file", async () => {
    const scripts = await packageScripts();
    const value = await spec();
    const auto = value.integrations?.sanity?.publish?.mode === "auto";
    const required = auto ? [...SANITY_SCRIPTS, ...AUTO_SCRIPTS] : SANITY_SCRIPTS;

    for (const name of required) {
      const command = scripts[name];
      expect(command, `missing ${name}`).toBeTruthy();
      const file = scriptFile(command ?? "");
      expect(file, `${name} does not reference src/sanity/cli`).toBeTruthy();
      await expect(access(join(root, file ?? ""))).resolves.toBe(undefined);
    }
  });

  test("never imports the engine, scripts, PageSpec or prototype", async () => {
    const files = await cliFiles();
    for (const name of files.filter((file) => file.endsWith(".ts"))) {
      const source = await readFile(join(cliRoot, name), "utf8");
      for (const moduleName of importedModules(source)) {
        for (const forbidden of FORBIDDEN_IMPORTS) {
          expect(moduleName, `${name} imports ${moduleName}`).not.toContain(forbidden);
        }
      }
    }
  });

  test("keeps the deploy workflow on the product script", async () => {
    const workflow = await readFile(join(root, ".github", "workflows", "deploy.yml"), "utf8");

    expect(workflow).toContain("npm run sanity:deploy:status");
    expect(workflow).not.toContain("npx tsx src/sanity/cli/deploy-status.ts");
  });

  test("gates the deploy workflow on DEPLOY_ENABLED without a push trigger", async () => {
    const workflow = await readFile(join(root, ".github", "workflows", "deploy.yml"), "utf8");

    expect(workflow).not.toMatch(/^\s*push:/m);
    expect(workflow).toContain("vars.DEPLOY_ENABLED");
    expect(workflow).toContain("--status disabled");
  });
});

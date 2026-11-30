import { describe, expect, it } from "vitest";
import {
  asPackageJson,
  rewriteEslintConfig,
  rewriteGitignore,
  rewriteLockfile,
  rewriteOpencodeConfig,
  rewritePackageJson,
  type JsonRecord,
  type PackageJson,
} from "../../../../src/engine/eject/plan";

const WORKFLOW_PACKAGE: PackageJson = {
  name: "fixture-site",
  version: "1.0.0",
  type: "module",
  scripts: {
    dev: "astro dev",
    build: "astro build",
    "test:e2e": "playwright test",
    "test:unit": "vitest run",
    "check:imports": "tsx scripts/smokes/check-imports.ts",
    "engine:run": "tsx scripts/run-workflow.ts",
    "engine:finalize": "tsx scripts/finalize.ts",
    "check:brand-assets": "tsx scripts/check-brand-assets.ts",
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
  allowScripts: {
    "better-sqlite3@13.0.3": true,
    "esbuild@0.28.2": true,
  },
};

function lockfile(): JsonRecord {
  return {
    name: "fixture-site",
    lockfileVersion: 3,
    packages: {
      "": {
        name: "fixture-site",
        dependencies: {
          astro: "^7.4.2",
          "@mastra/core": "^1.79.0",
          zod: "^4.6.7",
        },
        devDependencies: { vitest: "^5.0.5" },
      },
      "node_modules/astro": {
        version: "7.4.2",
        dependencies: { vite: "^7.0.0" },
      },
      "node_modules/vite": { version: "7.0.0" },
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
}

describe("rewritePackageJson", () => {
  it("keeps product scripts and dependencies and drops workflow ones", () => {
    const rewrite = rewritePackageJson(WORKFLOW_PACKAGE);

    expect(rewrite.packageJson.scripts).toEqual({
      dev: "astro dev",
      build: "astro build",
      "test:e2e": "playwright test",
      "check:brand-assets": "tsx scripts/check-brand-assets.ts",
    });
    expect(rewrite.packageJson.dependencies).toEqual({
      astro: "^7.4.2",
      react: "^19.3.1",
    });
    expect(rewrite.packageJson.devDependencies).toEqual({
      typescript: "^6.0.3",
    });
    expect(rewrite.packageJson.allowScripts).toBeUndefined();

    expect(rewrite.scripts.remove).toContain("engine:run");
    expect(rewrite.scripts.remove).toContain("test:unit");
    expect(rewrite.dependencies.remove).toEqual(expect.arrayContaining(["@mastra/core", "zod"]));
    expect(rewrite.devDependencies.remove).toEqual(
      expect.arrayContaining(["vitest", "@types/better-sqlite3"]),
    );
    expect(rewrite.removedAllowScripts).toEqual(
      expect.arrayContaining(["better-sqlite3@13.0.3", "esbuild@0.28.2"]),
    );
    expect(rewrite.changed).toBe(true);
  });

  it("is idempotent", () => {
    const first = rewritePackageJson(WORKFLOW_PACKAGE);
    const second = rewritePackageJson(first.packageJson);

    expect(second.changed).toBe(false);
    expect(second.packageJson).toEqual(first.packageJson);
  });

  it("rejects a non-object manifest", () => {
    expect(() => asPackageJson([])).toThrow(/JSON object/);
  });
});

describe("rewriteLockfile", () => {
  it("prunes unreachable workflow packages and root references", () => {
    const rewrite = rewriteLockfile(lockfile(), ["@mastra/core", "zod", "vitest"]);
    const packages = rewrite.lockfile.packages as Record<string, JsonRecord>;

    expect(Object.keys(packages).sort()).toEqual(["", "node_modules/astro", "node_modules/vite"]);
    expect(rewrite.removedEntries).toEqual(
      expect.arrayContaining([
        "node_modules/@mastra/core",
        "node_modules/@mastra/core/node_modules/get-tsconfig",
        "node_modules/@mastra/loggers",
        "node_modules/zod",
        "node_modules/vitest",
      ]),
    );

    const root = packages[""];
    expect(root.dependencies).toEqual({ astro: "^7.4.2" });
    expect(root.devDependencies).toBeUndefined();
    expect(rewrite.changed).toBe(true);
  });

  it("leaves lockfiles without a packages map untouched", () => {
    const legacy: JsonRecord = { lockfileVersion: 1, dependencies: {} };
    const rewrite = rewriteLockfile(legacy, ["zod"]);

    expect(rewrite.changed).toBe(false);
    expect(rewrite.lockfile).toBe(legacy);
  });
});

describe("rewriteOpencodeConfig", () => {
  it("removes workflow agents, plugins, and watcher paths", () => {
    const raw = JSON.stringify({
      $schema: "https://opencode.ai/config.json",
      model: "provider/model",
      default_agent: "spec-planner",
      plugins: ["opencode-triage"],
      permissions: [{ action: "skill", resource: "*", effect: "deny" }],
      compaction: { auto: true },
      acp: { max_file_read_lines: 100, send_diff_only: true },
      watcher: { ignore: ["data/**", "tests/engine/"] },
    });

    const parsed = JSON.parse(rewriteOpencodeConfig(raw)) as JsonRecord;

    expect(parsed.model).toBe("provider/model");
    expect(parsed.default_agent).toBeUndefined();
    expect(parsed.plugins).toBeUndefined();
    expect(JSON.stringify(parsed)).not.toContain("skill");
    expect(parsed.watcher).toEqual({
      ignore: [
        "node_modules/**",
        "dist/**",
        ".astro/**",
        "playwright-report/**",
        "test-results/**",
      ],
    });
  });
});

describe("config rewrites", () => {
  it("drops workflow gitignore entries and keeps product ones", () => {
    const next = rewriteGitignore(
      [
        "dist/",
        ".mastra/",
        "data/",
        "worktrees/",
        ".opencode/*",
        "!.opencode/agents/",
        "node_modules/",
      ].join("\n"),
    );

    expect(next).toContain("dist/");
    expect(next).toContain("node_modules/");
    expect(next).not.toContain(".mastra");
    expect(next).not.toContain("worktrees");
    expect(next).not.toContain(".opencode");
  });

  it("drops workflow eslint ignores and keeps syntax valid", () => {
    const source = `export default [
  {
    ignores: [
      "dist/**",
      ".mastra/**",
      ".agents/**",
      ".opencode/**",
      "data/**",
      "node_modules/**",
    ],
  },
];
`;

    const next = rewriteEslintConfig(source);

    expect(next).toContain('"dist/**"');
    expect(next).toContain('"node_modules/**"');
    expect(next).not.toContain(".mastra");
    expect(next).not.toContain("data/**");
  });
});

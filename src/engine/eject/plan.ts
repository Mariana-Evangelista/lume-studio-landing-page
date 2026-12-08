import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

export type JsonRecord = Record<string, unknown>;

export type PackageJson = JsonRecord & {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  allowScripts?: Record<string, boolean>;
};

export type SiteFeatures = {
  readonly i18n: boolean;
  readonly sanity: boolean;
  readonly assets: boolean;
};

/**
 * Paths owned by the workflow. Everything here is deleted by `engine:eject`.
 * Product code must not import any of these modules or assets.
 */
export const WORKFLOW_REMOVE_PATHS = [
  "page-spec.json",
  "page-spec.schema.json",
  "prototype",
  "src/engine",
  "src/mastra",
  "openspec",
  "data",
  "worktrees",
  ".workflow",
  ".mastra",
  ".astro",
  ".vercel",
  ".vscode",
  "dist",
  "playwright-report",
  "test-results",
  "AGENTS.md",
  "opencode.json",
  ".env.example",
  "scripts/design",
  "scripts/checks",
  "scripts/smokes",
  "scripts/pilots",
  "scripts/page-spec",
  "scripts/cleanup-workflow.ts",
  "scripts/cleanup-failed-run.ts",
  "scripts/doctor.ts",
  "scripts/eject.ts",
  "scripts/finalize.ts",
  "scripts/generate-icons.ts",
  "scripts/check-brand-assets.ts",
  "scripts/generate-spec-schema.ts",
  "scripts/list-runs.ts",
  "scripts/plan-workflow.ts",
  "scripts/production-setup.ts",
  "scripts/resume-workflow.ts",
  "scripts/run-workflow.ts",
  "scripts/status-workflow.ts",
  "tests/engine",
  "tests/setup.ts",
  "vitest.config.ts",
  "vitest.integration.config.ts",
  ".opencode",
  ".agents",
  "docs",
  "rules.example.md",
  "rules.md",
] as const;

/**
 * Product paths that must survive the eject. They are reported in the plan and
 * asserted by the tests; missing entries are simply omitted.
 */
export const PRODUCT_KEEP_PATHS = [
  "src/components",
  "src/layouts",
  "src/pages",
  "src/static-data",
  "src/config",
  "src/styles",
  "src/types",
  "src/i18n",
  "src/sanity",
  "src/images",
  "src/assets",
  "src/middleware.ts",
  "public",
  "tests/project",
  "tests/utils",
  "scripts/deploy",
  "scripts/preview",
  ".github",
  "vercel.json",
  "astro.config.mjs",
  "playwright.config.ts",
  "eslint.config.mjs",
  ".prettierrc.json",
  ".prettierignore",
  "tsconfig.json",
  "package.json",
  "package-lock.json",
  ".gitignore",
  ".nvmrc",
  "README.md",
] as const;

/** Scripts that remain in the product `package.json`. */
export const PRODUCT_SCRIPTS = [
  "dev",
  "build",
  "prebuild",
  "preview",
  "astro",
  "lint",
  "lint:fix",
  "format",
  "format:check",
  "typecheck",
  "test:e2e",
  "test:e2e:desktop",
  "test:e2e:laptop",
  "test:e2e:tablet",
  "test:e2e:mobile",
  "test:e2e:visual",
  "test:e2e:visual:update",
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
  "sanity:publish:test",
  "sanity:deploy:status",
  "sanity:baseline:check",
  "sanity:assets:orphans",
  "sanity:assets:prune",
] as const;

/** Packages that only exist to run the workflow. */
export const WORKFLOW_DEPENDENCIES = [
  "@mastra/acp",
  "@mastra/core",
  "@mastra/duckdb",
  "@mastra/libsql",
  "@mastra/loggers",
  "@mastra/memory",
  "@mastra/observability",
  "@types/better-sqlite3",
  "@types/cheerio",
  "@types/pixelmatch",
  "@types/pngjs",
  "better-sqlite3",
  "cheerio",
  "dotenv",
  "esbuild",
  "fast-glob",
  "mastra",
  "pixelmatch",
  "pngjs",
  "vitest",
  "zod",
] as const;

export const WORKFLOW_PATH_ROOTS = [
  "src/engine",
  "src/mastra",
  "openspec",
  "prototype",
  ".workflow",
  "data",
  "worktrees",
  "tests/engine",
  "scripts/design",
  "scripts/checks",
  "scripts/smokes",
  "scripts/pilots",
  "scripts/page-spec",
] as const;

export const WORKFLOW_SCRIPT_FILES = [
  "scripts/cleanup-workflow.ts",
  "scripts/cleanup-failed-run.ts",
  "scripts/doctor.ts",
  "scripts/eject.ts",
  "scripts/finalize.ts",
  "scripts/generate-spec-schema.ts",
  "scripts/list-runs.ts",
  "scripts/plan-workflow.ts",
  "scripts/production-setup.ts",
  "scripts/resume-workflow.ts",
  "scripts/run-workflow.ts",
  "scripts/status-workflow.ts",
] as const;

const WORKFLOW_GITIGNORE_ENTRIES = new Set([
  ".mastra/",
  ".mastra",
  ".runtime/",
  ".agents/",
  ".workflow/",
  "data/",
  "data/mastra.db",
  "data/mastra.db-*",
  "data/artifacts/",
  "worktrees/",
  ".opencode/*",
  "!.opencode/agents/",
  "!.opencode/agents/**",
  "!.opencode/skills/",
  "!.opencode/skills/**",
  ".vscode/",
  ".vscode",
  "!.env.example",
]);

const WORKFLOW_ESLINT_IGNORES = new Set([
  ".mastra/**",
  ".agents/**",
  ".opencode/**",
  "data/**",
  "worktrees/**",
  ".vscode/**",
]);

function asRecord(value: unknown): JsonRecord | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function asStringRecord(value: unknown): Record<string, string> | undefined {
  const record = asRecord(value);
  if (!record) return undefined;

  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (typeof entry === "string") result[key] = entry;
  }
  return result;
}

export function asPackageJson(value: unknown): PackageJson {
  const record = asRecord(value);
  if (!record) throw new Error("package.json must contain a JSON object");
  return record as PackageJson;
}

function filterDependencies(
  value: unknown,
  removed: Set<string>,
): { kept: Record<string, string>; removed: string[] } {
  const record = asStringRecord(value);
  if (!record) return { kept: {}, removed: [] };

  const kept: Record<string, string> = {};
  const removedNames: string[] = [];

  for (const [name, version] of Object.entries(record)) {
    if (removed.has(name)) {
      removedNames.push(name);
    } else {
      kept[name] = version;
    }
  }

  return { kept, removed: removedNames };
}

function allowScriptPackageName(key: string): string {
  const at = key.indexOf("@", 1);
  return at > 0 ? key.slice(0, at) : key;
}

export type PackageRewrite = {
  readonly packageJson: PackageJson;
  readonly scripts: { keep: string[]; remove: string[] };
  readonly dependencies: { keep: string[]; remove: string[] };
  readonly devDependencies: { keep: string[]; remove: string[] };
  readonly removedAllowScripts: string[];
  readonly changed: boolean;
};

const PRODUCT_FORMAT_FRAGMENTS = [' "docs/**/*.md"', ' "AGENTS.md"'] as const;

function rewriteProductFormatCommand(command: string): string {
  let next = command;
  for (const fragment of PRODUCT_FORMAT_FRAGMENTS) {
    next = next.replace(fragment, "");
  }
  return next;
}

/**
 * Rewrites a workflow `package.json` into a product-only manifest. Workflow
 * scripts and dependencies are dropped; product scripts and runtime packages
 * are preserved in their original order.
 */
export function rewritePackageJson(pkg: PackageJson): PackageRewrite {
  const removedPackages = new Set<string>(WORKFLOW_DEPENDENCIES);
  const productScripts = new Set<string>(PRODUCT_SCRIPTS);

  const scripts = pkg.scripts ?? {};
  const keptScripts: Record<string, string> = {};
  const removedScripts: string[] = [];

  for (const [name, command] of Object.entries(scripts)) {
    if (productScripts.has(name)) {
      keptScripts[name] =
        name === "format" || name === "format:check"
          ? rewriteProductFormatCommand(command)
          : command;
    } else {
      removedScripts.push(name);
    }
  }

  const dependencies = filterDependencies(pkg.dependencies, removedPackages);
  const devDependencies = filterDependencies(pkg.devDependencies, removedPackages);

  const allowScripts: Record<string, boolean> = {};
  const removedAllowScripts: string[] = [];
  for (const [key, enabled] of Object.entries(pkg.allowScripts ?? {})) {
    if (removedPackages.has(allowScriptPackageName(key))) {
      removedAllowScripts.push(key);
    } else {
      allowScripts[key] = enabled;
    }
  }

  const next: PackageJson = {};
  for (const [key, value] of Object.entries(pkg)) {
    if (key === "scripts") {
      next.scripts = keptScripts;
    } else if (key === "dependencies") {
      if (Object.keys(dependencies.kept).length > 0) next.dependencies = dependencies.kept;
    } else if (key === "devDependencies") {
      if (Object.keys(devDependencies.kept).length > 0) {
        next.devDependencies = devDependencies.kept;
      }
    } else if (key === "allowScripts") {
      if (Object.keys(allowScripts).length > 0) next.allowScripts = allowScripts;
    } else {
      next[key] = value;
    }
  }

  return {
    packageJson: next,
    scripts: {
      keep: Object.keys(keptScripts),
      remove: removedScripts,
    },
    dependencies: {
      keep: Object.keys(dependencies.kept),
      remove: dependencies.removed,
    },
    devDependencies: {
      keep: Object.keys(devDependencies.kept),
      remove: devDependencies.removed,
    },
    removedAllowScripts,
    changed: JSON.stringify(pkg) !== JSON.stringify(next),
  };
}

type LockEntry = JsonRecord & {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

function entryDependencyNames(entry: LockEntry): string[] {
  const names = new Set<string>();
  for (const key of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ] as const) {
    const record = asRecord(entry[key]);
    if (!record) continue;
    for (const name of Object.keys(record)) names.add(name);
  }
  return [...names];
}

function lockEntryName(path: string, entry: LockEntry): string {
  if (typeof entry.name === "string") return entry.name;

  const marker = "node_modules/";
  const index = path.lastIndexOf(marker);
  return index >= 0 ? path.slice(index + marker.length) : path;
}

export type LockfileRewrite = {
  readonly lockfile: JsonRecord;
  readonly removedEntries: string[];
  readonly changed: boolean;
};

/**
 * Prunes workflow packages from a lockfile without network access. Reachability
 * is resolved by package name from the kept root dependencies, which matches the
 * flat lockfile npm produces for this repository.
 */
export function rewriteLockfile(
  lockfile: JsonRecord,
  removedNames: readonly string[],
): LockfileRewrite {
  const packages = asRecord(lockfile.packages);
  if (!packages) {
    return { lockfile, removedEntries: [], changed: false };
  }

  const removed = new Set(removedNames);
  const rootEntry = asRecord(packages[""]) as LockEntry | undefined;
  if (!rootEntry) {
    return { lockfile, removedEntries: [], changed: false };
  }

  const filteredRoot: LockEntry = { ...rootEntry };
  for (const key of ["dependencies", "devDependencies", "optionalDependencies"] as const) {
    const record = asStringRecord(rootEntry[key]);
    if (!record) continue;

    const kept: Record<string, string> = {};
    for (const [name, version] of Object.entries(record)) {
      if (!removed.has(name)) kept[name] = version;
    }
    if (Object.keys(kept).length > 0) {
      filteredRoot[key] = kept;
    } else {
      delete filteredRoot[key];
    }
  }

  const pathsByName = new Map<string, string[]>();
  for (const [path, value] of Object.entries(packages)) {
    if (path === "") continue;
    const entry = asRecord(value) as LockEntry | undefined;
    if (!entry) continue;

    const name = lockEntryName(path, entry);
    const paths = pathsByName.get(name) ?? [];
    paths.push(path);
    pathsByName.set(name, paths);
  }

  const reachable = new Set<string>();
  const queue = entryDependencyNames(filteredRoot);

  while (queue.length > 0) {
    const name = queue.pop();
    if (!name || reachable.has(name)) continue;
    reachable.add(name);

    for (const path of pathsByName.get(name) ?? []) {
      const entry = asRecord(packages[path]) as LockEntry | undefined;
      if (!entry) continue;
      queue.push(...entryDependencyNames(entry));
    }
  }

  const nextPackages: Record<string, unknown> = {};
  const removedEntries: string[] = [];
  const keptPaths = new Set<string>();

  for (const [path, value] of Object.entries(packages)) {
    if (path === "") {
      nextPackages[path] = filteredRoot;
      keptPaths.add(path);
      continue;
    }

    const entry = asRecord(value) as LockEntry | undefined;
    if (!entry) {
      nextPackages[path] = value;
      keptPaths.add(path);
      continue;
    }

    const name = lockEntryName(path, entry);
    if (reachable.has(name)) {
      nextPackages[path] = value;
      keptPaths.add(path);
    } else {
      removedEntries.push(path);
    }
  }

  // Nested duplicates keep generic package names, so they look reachable. Drop
  // any entry whose parent package path is no longer kept.
  let changed = true;
  while (changed) {
    changed = false;
    for (const path of Object.keys(nextPackages)) {
      if (path === "") continue;
      const marker = "/node_modules/";
      const index = path.lastIndexOf(marker);
      if (index <= 0) continue;

      const parent = path.slice(0, index);
      if (keptPaths.has(parent)) continue;

      delete nextPackages[path];
      keptPaths.delete(path);
      removedEntries.push(path);
      changed = true;
    }
  }

  const next: JsonRecord = { ...lockfile, packages: nextPackages };
  return {
    lockfile: next,
    removedEntries,
    changed: removedEntries.length > 0 || JSON.stringify(lockfile) !== JSON.stringify(next),
  };
}

function stringifyJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function rewriteGitignore(content: string): string {
  const lines = content.split(/\r?\n/);
  const kept = lines.filter((line) => !WORKFLOW_GITIGNORE_ENTRIES.has(line.trim()));

  while (kept.length > 0 && kept[kept.length - 1].trim() === "") {
    kept.pop();
  }

  if (!kept.some((line) => line.trim() === "AGENTS.md")) {
    kept.push("", "# local agent rules", "AGENTS.md");
  }

  return `${kept.join("\n")}\n`;
}

const PRODUCT_PRETTIER_IGNORE_PATHS = [
  "dist/",
  ".vercel/",
  ".astro/",
  "node_modules/",
  "coverage/",
  "playwright-report/",
  "test-results/",
  "package-lock.json",
  "src/assets/",
  "public/",
  "tests/project/visual/**/*-snapshots/",
] as const;

export function rewritePrettierIgnore(): string {
  return `${PRODUCT_PRETTIER_IGNORE_PATHS.join("\n")}\n`;
}

const WORKFLOW_TSCONFIG_EXCLUDES = new Set([
  "worktrees",
  "prototype",
  "data",
  ".mastra",
  ".workflow",
]);

export function rewriteTsconfig(content: string): string {
  const parsed = JSON.parse(content) as { exclude?: string[] };
  if (Array.isArray(parsed.exclude)) {
    parsed.exclude = parsed.exclude.filter((entry) => !WORKFLOW_TSCONFIG_EXCLUDES.has(entry));
  }
  return stringifyJson(parsed);
}

const WORKFLOW_ONLY_WORKFLOW_TESTS = ["test:unit", "test:integration"] as const;

export function rewriteWorkflowCommands(content: string): string {
  const kept = content.split(/\r?\n/).filter((line) => {
    const trimmed = line.trim();
    return !WORKFLOW_ONLY_WORKFLOW_TESTS.some((script) => trimmed === `- run: npm run ${script}`);
  });
  return `${kept.join("\n")}\n`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function rewriteEslintConfig(content: string): string {
  let next = content;

  for (const entry of WORKFLOW_ESLINT_IGNORES) {
    const pattern = new RegExp(`\\s*"${escapeRegExp(entry)}"\\s*,?`, "g");
    next = next.replace(pattern, "");
  }

  return next;
}

export function productReadme(options: {
  name: string;
  features: SiteFeatures;
  keep: readonly string[];
  scripts: readonly string[];
}): string {
  const { name, features, keep, scripts } = options;
  const lines: string[] = [
    `# ${name}`,
    "",
    "Production website built with Astro, Tailwind CSS, and React islands.",
    "",
    "## Stack",
    "",
    "- Astro + TypeScript",
    "- Tailwind CSS v4 with design tokens",
    "- React for interactive islands",
    "- Playwright for end-to-end and visual regression tests",
    "",
    "## Requirements",
    "",
    "- Node.js 22.23.4 or later",
    "- npm",
    "",
    "## Getting started",
    "",
    "```bash",
    "npm install",
    "npm run dev",
    "```",
    "",
    "## Structure",
    "",
    "```text",
  ];

  for (const path of keep.filter((entry) => !entry.endsWith(".json"))) {
    lines.push(path);
  }

  lines.push("```", "", "## Copy and configuration", "");
  lines.push(
    "- Site metadata lives in `src/config`.",
    "- Visible copy lives in `src/static-data`.",
  );

  if (features.i18n) {
    lines.push("- Locale routing and resolution live in `src/i18n`. URLs are locale-prefixed.");
  } else {
    lines.push("- The site is single-locale; there is no `src/i18n` folder.");
  }

  if (features.sanity) {
    lines.push(
      "- Sanity is an editorial overlay for allowlisted copy and images. Public pages read `src/static-data`, `src/assets/sanity/defaults` and the committed overrides manifest; the public build never calls Sanity.",
      "",
      "## Sanity Studio and preview",
      "",
      "- `/admin` mounts the embedded Studio. `/preview` renders the Studio perspective: drafts shows unpublished edits and published shows the last published documents.",
      "- `/preview` and `/admin` are private: `noindex`, `no-store`, never linked from public pages and never listed in `sitemap.xml`.",
      "- Only the preview route resolves drafts. Public pages stay static and never read Sanity at runtime.",
      "- Environment: `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET`, `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, `SANITY_PREVIEW_SECRET` and optional `SANITY_STUDIO_URL`. Development and production never share a dataset.",
      "",
      "## Publishing and promotion",
      "",
      "- `integrations.sanity.publish` selects manual or auto publishing. Manual promotes the approved copy in a pull request. Auto runs the webhook, relay, promotion, tests, build, preview smoke, bot commit and production promotion without a pull request.",
      "- Promote approved content with `npm run sanity:content:pull`; it runs copy and media in one transaction and rolls back on failure.",
      "- Check drift with `npm run sanity:content:check`. Promote only copy with `npm run sanity:copy:pull` or only media with `npm run sanity:media`.",
      "- `npm run sanity:publish:test` runs the development pipeline without commit or deploy. On localhost the Publish action publishes the document and calls the local relay.",
      "- `npm run sanity:deploy:status` writes the status document shown in the Studio.",
      "- `DEPLOY_ENABLED` is `false` by default and the deploy workflow never runs on push. Set the repository variable and run **Actions -> deploy -> Run workflow**, or publish in the Studio when auto mode is enabled.",
      "- Roll back by promoting the last known good deployment in the Vercel dashboard or with `vercel rollback`, then run the deploy workflow again.",
      "",
      "## Media and alt",
      "",
      "- `src/assets/sanity/defaults` is the committed seed, `src/assets/sanity/overrides` holds published media, and `src/images/sanity-manifest.json` is the committed manifest. The public build downloads nothing.",
      "- `npm run sanity:media` promotes published images, alt and enabled video. `npm run sanity:media:check` validates the manifest and files offline and runs in CI.",
      "- `npm run sanity:seed` fills empty development fields, `npm run sanity:seed:reset` replaces the development baseline, and `npm run sanity:seed:production` / `npm run sanity:seed:production:reset` do the same for production.",
      "- Content image slots require alt text (1-160 characters, no HTML); decorative slots require an empty alt. Replacing or adding an image requires a new alt.",
      "- `npm run sanity:assets:orphans` and `npm run sanity:assets:prune` are manual storage maintenance commands and never run in a build or deploy.",
    );
  }

  lines.push(
    "",
    "## Production setup",
    "",
    "- GitHub secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.",
    "- GitHub variable: `DEPLOY_ENABLED=false` until every secret exists. The deploy workflow runs only from manual dispatch or, with auto publishing, from the Sanity webhook.",
    "- Vercel environment: the production variables the deployed site reads at build time.",
    "- Manual steps: create the Vercel project and domain, configure DNS, HTTPS and the `www` redirect, add every secret, then set `DEPLOY_ENABLED=true`.",
  );

  if (features.sanity) {
    lines.push(
      "- GitHub secrets for Sanity: `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN` and, with auto publish, `DEPLOY_BOT_TOKEN`.",
      "- Vercel environment for Sanity: `SANITY_ENV=production`, `SANITY_PROJECT_ID`, `PUBLIC_SANITY_PROJECT_ID`, `SANITY_DATASET`, `PUBLIC_SANITY_DATASET`, `SANITY_API_VERSION`, `SANITY_READ_TOKEN`, `SANITY_WRITE_TOKEN`, `SANITY_PREVIEW_SECRET` and, with auto publish, `SANITY_PUBLISH_SECRET`, `GITHUB_DISPATCH_TOKEN` and `GITHUB_REPOSITORY`.",
      "- Sanity manual steps: create the production dataset, run `npm run sanity:seed:production`, add the production domain to the CORS origins, point the publish webhook at `/api/sanity/publish` with `SANITY_PUBLISH_SECRET` and invite the Studio members.",
    );
  }

  lines.push(
    "",
    "## Validation",
    "",
    "- `npm run lint`",
    "- `npm run typecheck`",
    "- `npm run build`",
    "- `npm run test:e2e`",
    "- `npm run check:brand-assets`",
    "- `npm run format:check`",
  );

  if (features.sanity) {
    lines.push("- `npm run sanity:content:check`", "- `npm run sanity:media:check`");
  }

  lines.push(
    "",
    "## Quality",
    "",
    "- Product code is rewritten from the design manifest, never transcribed from source design files.",
    "- No comments in product code; identifiers are English and semantic.",
    "- No `px` and no arbitrary `px` Tailwind values. Use relative units or canonical utilities.",
    "- Replace arbitrary values that match a canonical utility: `w-[32rem]` -> `w-lg`, `max-w-[32rem]` -> `max-w-lg`, `p-[2rem]` -> `p-8`, `text-[0.875rem]` -> `text-sm`, `rounded-[0.5rem]` -> `rounded-lg`.",
    "- `src/styles/global.css` is the only product CSS file and owns the Tailwind preflight import and `@theme` tokens.",
    "- Prettier formats product code and tests and sorts Tailwind classes.",
    "- Static Astro by default; hydrate only interactive React islands.",
    "",
  );

  lines.push("", "## Scripts", "", "| Command | Description |", "| --- | --- |");

  const descriptions: Record<string, string> = {
    dev: "Start the Astro development server.",
    build: "Build the production output.",
    preview: "Preview the production build.",
    lint: "Run ESLint.",
    "lint:fix": "Run ESLint with autofix.",
    format: "Format product code, tests and docs with Prettier.",
    "format:check": "Verify Prettier formatting.",
    typecheck: "Run Astro and TypeScript checks.",
    "test:e2e": "Run Playwright end-to-end and visual tests.",
    "test:e2e:desktop": "Run Playwright on the desktop viewport.",
    "test:e2e:laptop": "Run Playwright on the laptop viewport.",
    "test:e2e:tablet": "Run Playwright on the tablet viewport.",
    "test:e2e:mobile": "Run Playwright on the mobile viewport.",
    "test:e2e:visual": "Run only the @visual snapshots.",
    "test:e2e:visual:update": "Update the @visual snapshots intentionally.",
    "generate:icons": "Compose the app icons from public/favicon.svg.",
    "check:brand-assets": "Verify the provided brand assets and composed icons.",
    "sanity:seed": "Fill empty copy and media fields from the code baseline.",
    "sanity:seed:reset": "Replace the development Sanity baseline.",
    "sanity:seed:production": "Fill the production Sanity dataset.",
    "sanity:seed:production:reset": "Replace the production Sanity dataset.",
    "sanity:media": "Promote published images, alt and enabled video into committed assets.",
    "sanity:media:check": "Validate the committed media manifest and files offline.",
    "sanity:copy:pull": "Promote approved Sanity copy into src/static-data.",
    "sanity:copy:check": "Report drift between the published copy and the code.",
    "sanity:content:pull": "Promote copy, images and alt in one transaction.",
    "sanity:content:check": "Report copy drift and validate committed media.",
    "sanity:publish:test": "Run the development publish pipeline on published content without commit or deploy.",
    "sanity:deploy:status": "Write the deployment status document for the publish pipeline.",
    "sanity:baseline:check": "Compare the published Sanity baseline with the code copy without failing.",
    "sanity:assets:orphans": "List Sanity assets unreferenced by the document.",
    "sanity:assets:prune": "Remove listed Sanity assets after the grace period.",
    "preview:build": 'Build a draft preview for a static host (`preview.mode: "build"`).',
  };

  for (const script of scripts) {
    lines.push(`| \`npm run ${script}\` | ${descriptions[script] ?? ""} |`);
  }

  lines.push(
    "",
    "## Deployment",
    "",
    "- Deployment values live in `src/config`.",
    "- `deployment.adapter` identifies the host; it selects the Astro adapter and",
    "  the native header configuration. Never hardcode a host in product code.",
    "- Serve `dist/` with `public/_headers` for security and cache policy.",
    "- `/preview` and `/admin` are private: noindex, no-store, and never linked",
    "  from production pages.",
    "- DNS, host, HTTPS, and the `www` redirect are configured on the host.",
    "",
  );

  return lines.join("\n");
}

export type EjectRewrite = {
  readonly path: string;
  readonly changed: boolean;
  readonly content: string;
  readonly summary: string[];
};

export type EjectPlan = {
  readonly root: string;
  readonly remove: string[];
  readonly missing: string[];
  readonly rewrites: EjectRewrite[];
  readonly keep: string[];
  readonly features: SiteFeatures;
  readonly scripts: { keep: string[]; remove: string[] };
  readonly dependencies: { keep: string[]; remove: string[] };
  readonly devDependencies: { keep: string[]; remove: string[] };
  readonly lockfileRemoved: string[];
};

async function exists(path: string): Promise<boolean> {
  return existsSync(path);
}

async function detectFeatures(root: string, pkg: PackageJson): Promise<SiteFeatures> {
  const rootEntries = await readdir(root, { withFileTypes: true }).catch(() => []);

  return {
    i18n: await exists(join(root, "src", "i18n")),
    sanity:
      (await exists(join(root, "src", "sanity"))) ||
      rootEntries.some((entry) => entry.isFile() && entry.name.startsWith("sanity.config.")) ||
      Boolean(pkg.dependencies?.["@sanity/client"] ?? pkg.devDependencies?.["@sanity/client"]),
    assets: await exists(join(root, "src", "assets")),
  };
}

async function readIfExists(path: string): Promise<string | undefined> {
  return (await exists(path)) ? readFile(path, "utf8") : undefined;
}

async function existingKeepPaths(root: string): Promise<string[]> {
  const keep: string[] = [];

  for (const path of PRODUCT_KEEP_PATHS) {
    if (await exists(join(root, path))) keep.push(path);
  }

  const srcEntries = await readdir(join(root, "src"), { withFileTypes: true }).catch(() => []);
  for (const entry of srcEntries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === "engine" || entry.name === "mastra") continue;
    const path = `src/${entry.name}`;
    if (!keep.includes(path)) keep.push(path);
  }

  return keep;
}

export async function buildEjectPlan(root: string): Promise<EjectPlan> {
  const packagePath = join(root, "package.json");
  if (!(await exists(packagePath))) {
    throw new Error(`No package.json found at ${packagePath}`);
  }

  const pkg = asPackageJson(JSON.parse(await readFile(packagePath, "utf8")));
  const packageRewrite = rewritePackageJson(pkg);
  const features = await detectFeatures(root, pkg);

  const remove: string[] = [];
  const missing: string[] = [];
  for (const path of WORKFLOW_REMOVE_PATHS) {
    if (await exists(join(root, path))) {
      remove.push(path);
    } else {
      missing.push(path);
    }
  }

  const rewrites: EjectRewrite[] = [];

  const pushRewrite = (
    path: string,
    original: string | undefined,
    content: string,
    summary: string[],
  ): void => {
    if (original === content) return;
    rewrites.push({ path, changed: original !== content, content, summary });
  };

  pushRewrite(
    "package.json",
    await readFile(packagePath, "utf8"),
    stringifyJson(packageRewrite.packageJson),
    [
      ...packageRewrite.scripts.remove.map((name) => `remove script "${name}"`),
      ...packageRewrite.dependencies.remove.map((name) => `remove dependency "${name}"`),
      ...packageRewrite.devDependencies.remove.map((name) => `remove devDependency "${name}"`),
      ...packageRewrite.removedAllowScripts.map((name) => `remove allowScripts entry "${name}"`),
    ],
  );

  const lockPath = join(root, "package-lock.json");
  const lockRaw = await readIfExists(lockPath);
  let lockfileRemoved: string[] = [];
  if (lockRaw !== undefined) {
    const lockRewrite = rewriteLockfile(asRecord(JSON.parse(lockRaw)) ?? {}, [
      ...packageRewrite.dependencies.remove,
      ...packageRewrite.devDependencies.remove,
    ]);
    lockfileRemoved = lockRewrite.removedEntries;
    pushRewrite("package-lock.json", lockRaw, stringifyJson(lockRewrite.lockfile), [
      `remove ${lockRewrite.removedEntries.length} lockfile entries`,
    ]);
  }

  const keep = await existingKeepPaths(root);
  const keptScripts = packageRewrite.scripts.keep;
  pushRewrite(
    "README.md",
    await readIfExists(join(root, "README.md")),
    productReadme({
      name: pkg.name ?? "website",
      features,
      keep,
      scripts: keptScripts,
    }),
    ["replace workflow README with product README"],
  );

  const gitignoreRaw = await readIfExists(join(root, ".gitignore"));
  if (gitignoreRaw !== undefined) {
    pushRewrite(".gitignore", gitignoreRaw, rewriteGitignore(gitignoreRaw), [
      "remove workflow ignore entries",
      "ignore local agent rules",
    ]);
  }

  const prettierIgnoreRaw = await readIfExists(join(root, ".prettierignore"));
  if (prettierIgnoreRaw !== undefined) {
    pushRewrite(".prettierignore", prettierIgnoreRaw, rewritePrettierIgnore(), [
      "keep product ignore paths",
    ]);
  }

  const tsconfigRaw = await readIfExists(join(root, "tsconfig.json"));
  if (tsconfigRaw !== undefined) {
    pushRewrite("tsconfig.json", tsconfigRaw, rewriteTsconfig(tsconfigRaw), [
      "drop workflow excludes",
    ]);
  }

  for (const workflow of ["ci.yml", "deploy.yml"] as const) {
    const path = `.github/workflows/${workflow}`;
    const raw = await readIfExists(join(root, path));
    if (raw !== undefined) {
      pushRewrite(path, raw, rewriteWorkflowCommands(raw), [
        "remove workflow-only unit and integration test steps",
      ]);
    }
  }

  const eslintRaw = await readIfExists(join(root, "eslint.config.mjs"));
  if (eslintRaw !== undefined) {
    pushRewrite("eslint.config.mjs", eslintRaw, rewriteEslintConfig(eslintRaw), [
      "remove workflow ignore entries",
    ]);
  }

  return {
    root,
    remove,
    missing,
    rewrites,
    keep,
    features,
    scripts: packageRewrite.scripts,
    dependencies: packageRewrite.dependencies,
    devDependencies: packageRewrite.devDependencies,
    lockfileRemoved,
  };
}

export function serializeEjectPlan(plan: EjectPlan): JsonRecord {
  return {
    root: plan.root,
    remove: plan.remove,
    missing: plan.missing,
    rewrites: plan.rewrites.map((rewrite) => ({
      path: rewrite.path,
      changed: rewrite.changed,
      summary: rewrite.summary,
    })),
    keep: plan.keep,
    features: plan.features,
    scripts: plan.scripts,
    dependencies: plan.dependencies,
    devDependencies: plan.devDependencies,
    lockfileRemoved: plan.lockfileRemoved,
  };
}

export type EjectResult = {
  readonly plan: EjectPlan;
  readonly applied: boolean;
  readonly removed: string[];
  readonly rewritten: string[];
};

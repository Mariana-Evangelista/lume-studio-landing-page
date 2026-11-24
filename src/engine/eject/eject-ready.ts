import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import {
  extractImportSpecifiers,
  getPackageName,
  walkSourceFiles,
} from "../checks/source-imports";
import {
  asPackageJson,
  PRODUCT_SCRIPTS,
  WORKFLOW_DEPENDENCIES,
  WORKFLOW_PATH_ROOTS,
  WORKFLOW_SCRIPT_FILES,
  type PackageJson,
} from "./plan";

export type EjectReadyViolation = {
  readonly path: string;
  readonly code: string;
  readonly message: string;
};

export type EjectReadyResult =
  | { success: true; violations: []; scanned: string[] }
  | { success: false; violations: EjectReadyViolation[]; scanned: string[] };

const PRODUCT_CONFIG_FILES = [
  "astro.config.mjs",
  "playwright.config.ts",
  "tailwind.config.mjs",
  "eslint.config.mjs",
  "sanity.config.ts",
  "sanity.config.js",
] as const;

const WORKFLOW_PACKAGES = new Set<string>(WORKFLOW_DEPENDENCIES);
const PRODUCT_SCRIPT_NAMES = new Set<string>(PRODUCT_SCRIPTS);
const WORKFLOW_SCRIPT_FILE_SET = new Set<string>(WORKFLOW_SCRIPT_FILES);
const WORKFLOW_PATH_ROOT_SET = new Set<string>(WORKFLOW_PATH_ROOTS);

const WORKFLOW_REFERENCE_TOKENS = [
  "scripts/design",
  "scripts/checks",
  "scripts/smokes",
  "scripts/engine",
  "scripts/run-workflow",
  "scripts/cleanup-workflow",
  "scripts/generate-og",
  "scripts/generate-spec-schema",
  "page-spec",
  "src/engine",
  "src/mastra",
  "openspec",
  "prototype/",
  ".workflow",
  "tests/engine",
] as const;

function normalizePath(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

function isPageSpec(path: string): boolean {
  return /(^|\/)page-spec[^/]*$/.test(path);
}

function isForbiddenPath(path: string): boolean {
  const normalized = normalizePath(path);

  if (isPageSpec(normalized)) return true;
  if (WORKFLOW_SCRIPT_FILE_SET.has(normalized)) return true;

  for (const root of WORKFLOW_PATH_ROOT_SET) {
    if (normalized === root || normalized.startsWith(`${root}/`)) return true;
  }

  return false;
}

function resolveSpecifier(root: string, file: string, specifier: string): string {
  if (!specifier.startsWith(".")) {
    return normalizePath(specifier);
  }

  return normalizePath(relative(root, resolve(dirname(file), specifier)).split(sep).join("/"));
}

function checkFile(
  root: string,
  file: string,
  content: string,
  violations: EjectReadyViolation[],
): void {
  const location = normalizePath(relative(root, file));

  for (const specifier of extractImportSpecifiers(file, content)) {
    if (isPageSpec(specifier)) {
      violations.push({
        path: location,
        code: "page_spec_import",
        message: `imports PageSpec module "${specifier}"`,
      });
      continue;
    }

    const packageName = getPackageName(specifier);
    if (packageName && (WORKFLOW_PACKAGES.has(packageName) || packageName.startsWith("@mastra/"))) {
      violations.push({
        path: location,
        code: "workflow_package_import",
        message: `imports workflow-only package "${packageName}"`,
      });
      continue;
    }

    const resolved = resolveSpecifier(root, file, specifier);
    if (isForbiddenPath(resolved)) {
      violations.push({
        path: location,
        code: "workflow_path_import",
        message: `imports workflow-only path "${specifier}"`,
      });
    }
  }

  if (location === "playwright.config.ts" && content.includes("tests/engine")) {
    violations.push({
      path: location,
      code: "workflow_test_reference",
      message: "references workflow engine tests",
    });
  }
}

function checkPackageScripts(
  pkg: PackageJson,
  violations: EjectReadyViolation[],
): void {
  for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
    if (!PRODUCT_SCRIPT_NAMES.has(name)) continue;

    for (const token of WORKFLOW_REFERENCE_TOKENS) {
      if (command.includes(token)) {
        violations.push({
          path: "package.json",
          code: "workflow_script",
          message: `product script "${name}" depends on workflow path "${token}"`,
        });
      }
    }
  }
}

function isEjectReady(
  result: { violations: EjectReadyViolation[]; scanned: string[] },
): EjectReadyResult {
  return result.violations.length === 0
    ? { success: true, violations: [], scanned: result.scanned }
    : { success: false, violations: result.violations, scanned: result.scanned };
}

/**
 * Validates that the product surface no longer depends on workflow modules,
 * assets, scripts, or tests so `engine:eject` cannot produce a broken site.
 */
export async function checkEjectReady(
  options: { root?: string } = {},
): Promise<EjectReadyResult> {
  const root = resolve(options.root ?? process.cwd());
  const violations: EjectReadyViolation[] = [];
  const scanned: string[] = [];

  const srcRoot = join(root, "src");
  const skipDirs = new Set([
    join(srcRoot, "engine"),
    join(srcRoot, "mastra"),
    join(root, "node_modules"),
  ]);

  const sourceFiles = [
    ...(await walkSourceFiles(join(root, "src"), { skipDirs })),
    ...(await walkSourceFiles(join(root, "tests", "project"))),
    ...(await walkSourceFiles(join(root, "tests", "utils"))),
  ];

  for (const file of sourceFiles) {
    const content = await readFile(file, "utf8");
    scanned.push(file);
    checkFile(root, file, content, violations);
  }

  for (const name of PRODUCT_CONFIG_FILES) {
    const file = join(root, name);
    if (!existsSync(file)) continue;
    const content = await readFile(file, "utf8");
    scanned.push(file);
    checkFile(root, file, content, violations);
  }

  const packagePath = join(root, "package.json");
  if (existsSync(packagePath)) {
    const pkg = asPackageJson(JSON.parse(await readFile(packagePath, "utf8")));
    scanned.push(packagePath);
    checkPackageScripts(pkg, violations);
  }

  return isEjectReady({ violations, scanned });
}

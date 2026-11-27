import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import fg from "fast-glob";
import { findCopyEntry, hasVisibleText } from "../../src/engine/validators/copy-content";
import type { FontAsset } from "../../src/engine/schemas";
import { inspectPrototypeFonts, type FontInspectionIssue } from "./fonts";
import { validatePrototypePackage } from "../design/prototype-package";
import { PageSpecGeneratorError } from "./errors";

export type PrototypePageSource = {
  path: string;
  html: string;
};

export type PrototypePackageInput = {
  root: string;
  entry: string;
  copy: Record<string, unknown>;
  report?: Record<string, unknown>;
  pages: PrototypePageSource[];
  screenshots: string[];
  fonts: FontAsset[];
  fontErrors: FontInspectionIssue[];
  warnings: string[];
};

const PROTOTYPE_ENTRY = "index.html";
const PROTOTYPE_COPY = "copy.json";
const PROTOTYPE_REPORT = "design-report.json";
const PROTOTYPE_SCREENSHOTS = "screenshots";
const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|avif)$/i;
const PAGE_GLOB = "**/*.html";

export function readRulesFile(path: string): string {
  if (!existsSync(path) || !statSync(path).isFile()) {
    throw new PageSpecGeneratorError(
      "rules_missing",
      `rules.md was not found at ${path}. Add the project facts before generating a PageSpec.`,
    );
  }

  const content = readFileSync(path, "utf8").trim();
  if (content.length === 0) {
    throw new PageSpecGeneratorError(
      "rules_missing",
      `rules.md at ${path} is empty. Add the project facts before generating a PageSpec.`,
    );
  }

  return content;
}

function comparePagePaths(first: string, second: string): number {
  if (first === PROTOTYPE_ENTRY) return -1;
  if (second === PROTOTYPE_ENTRY) return 1;
  return first.localeCompare(second);
}

async function readPages(root: string): Promise<PrototypePageSource[]> {
  const paths = await fg(PAGE_GLOB, {
    cwd: root,
    onlyFiles: true,
    dot: true,
    ignore: ["**/node_modules/**"],
  });

  return paths.sort(comparePagePaths).map((path) => ({
    path,
    html: readFileSync(join(root, path), "utf8").trim(),
  }));
}

function readScreenshots(root: string): string[] {
  const directory = join(root, PROTOTYPE_SCREENSHOTS);
  if (!existsSync(directory) || !statSync(directory).isDirectory()) {
    return [];
  }

  return readdirSync(directory)
    .filter((file) => IMAGE_EXTENSIONS.test(file))
    .sort((first, second) => first.localeCompare(second));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function collectCopyKeys(copy: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];

  for (const [key, value] of Object.entries(copy)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      const nested = collectCopyKeys(value, path);
      keys.push(...(nested.length > 0 ? nested : [path]));
    } else {
      keys.push(path);
    }
  }

  return keys.sort((first, second) => first.localeCompare(second));
}

function isGuidanceKey(key: string): boolean {
  return key === "guidance" || key.endsWith(".guidance");
}

export function collectVisibleCopyKeys(copy: Record<string, unknown>): string[] {
  return collectCopyKeys(copy).filter(
    (key) => !isGuidanceKey(key) && hasVisibleText(findCopyEntry(copy, key)),
  );
}

export function collectGuidanceCopyKeys(copy: Record<string, unknown>): string[] {
  const visible = new Set(collectVisibleCopyKeys(copy));
  return collectCopyKeys(copy).filter((key) => !visible.has(key));
}

export async function collectPrototypePackage(root: string): Promise<PrototypePackageInput> {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new PageSpecGeneratorError(
      "prototype_invalid",
      `Prototype package was not found at ${root}. Add it before generating a PageSpec.`,
    );
  }

  const validation = validatePrototypePackage(root, {
    entry: PROTOTYPE_ENTRY,
    copy: PROTOTYPE_COPY,
    report: PROTOTYPE_REPORT,
    screenshots: PROTOTYPE_SCREENSHOTS,
    requireScreenshots: true,
  });

  if (!validation.success) {
    throw new PageSpecGeneratorError(
      "prototype_invalid",
      `Prototype package at ${validation.root} does not match the root layout.`,
      validation.errors.map((error) => `${error.path}: ${error.message} (${error.code})`),
    );
  }

  const fontInspection = inspectPrototypeFonts(validation.root);

  return {
    root: validation.root,
    entry: PROTOTYPE_ENTRY,
    copy: validation.copy ?? {},
    report: validation.report,
    pages: await readPages(validation.root),
    screenshots: readScreenshots(validation.root),
    fonts: fontInspection.fonts,
    fontErrors: fontInspection.errors,
    warnings: [...validation.warnings, ...fontInspection.warnings],
  };
}

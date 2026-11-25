import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { CopyFileSchema, DesignReportSchema } from "../../src/engine/schemas";

export type PrototypePackageError = {
  path: string;
  message: string;
  code: string;
};

export type PrototypeCopy = Record<string, unknown>;
export type PrototypeDesignReport = Record<string, unknown>;

export type ValidatePrototypePackageOptions = {
  entry?: string;
  copy?: string;
  report?: string;
  screenshots?: string;
  allowMissingRoot?: boolean;
  requireScreenshots?: boolean;
  /** Project locales; enables per-locale `copy.json` validation. */
  locales?: readonly string[];
  defaultLocale?: string;
};

export type PrototypePackageValidationResult =
  | {
      success: true;
      root: string;
      warnings: string[];
      copy?: PrototypeCopy;
      report?: PrototypeDesignReport;
    }
  | {
      success: false;
      root: string;
      errors: PrototypePackageError[];
      warnings: string[];
    };

export type PrototypeCopyResolution = {
  /** True when copy.json is keyed by locale. */
  perLocale: boolean;
  /** Copy to write for each configured locale (shared copy is repeated). */
  locales: Record<string, PrototypeCopy>;
  warnings: string[];
  errors: PrototypePackageError[];
};

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|avif)$/i;

function isPlainObject(value: unknown): value is PrototypeCopy {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Resolves `copy.json` into per-locale copy. A file whose top-level keys match
 * project locales is treated as per-locale; otherwise the same copy is shared
 * by every locale (the single-locale backward-compatible format).
 */
export function resolvePrototypeCopy(
  copy: PrototypeCopy,
  options: { locales?: readonly string[]; defaultLocale?: string } = {},
): PrototypeCopyResolution {
  const locales = [...(options.locales ?? [])];
  const warnings: string[] = [];
  const errors: PrototypePackageError[] = [];

  if (locales.length === 0) {
    return { perLocale: false, locales: {}, warnings, errors };
  }

  const localeKeys = Object.keys(copy).filter((key) => locales.includes(key));
  if (localeKeys.length === 0) {
    if (locales.length > 1) {
      warnings.push(
        `copy.json has no per-locale keys (${locales.join(", ")}); the same copy is used for every locale.`,
      );
    }
    return {
      perLocale: false,
      locales: Object.fromEntries(locales.map((locale) => [locale, copy])),
      warnings,
      errors,
    };
  }

  const byLocale: Record<string, PrototypeCopy> = {};
  for (const locale of locales) {
    if (!(locale in copy)) {
      errors.push({
        path: `copy.json.${locale}`,
        message: `copy.json is per-locale but locale "${locale}" is missing.`,
        code: "copy_locale_missing",
      });
      continue;
    }

    const value = copy[locale];
    if (!isPlainObject(value)) {
      errors.push({
        path: `copy.json.${locale}`,
        message: `copy.json locale "${locale}" must be an object.`,
        code: "copy_locale_invalid",
      });
      continue;
    }

    byLocale[locale] = value;
  }

  const ignored = Object.keys(copy).filter((key) => !locales.includes(key));
  if (ignored.length > 0) {
    warnings.push(
      `copy.json is per-locale; ignored non-locale top-level keys: ${ignored.join(", ")}.`,
    );
  }

  return { perLocale: true, locales: byLocale, warnings, errors };
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function validateCopy(
  root: string,
  errors: PrototypePackageError[],
  fileName = "copy.json",
): PrototypeCopy | undefined {
  const copyPath = join(root, fileName);

  if (!existsSync(copyPath)) {
    errors.push({
      path: fileName,
      message: `${fileName} is required`,
      code: "copy_missing",
    });
    return undefined;
  }

  try {
    const parsed = CopyFileSchema.safeParse(readJson(copyPath));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          path: [fileName, ...issue.path.map(String)].join("."),
          message: issue.message,
          code: "copy_invalid",
        });
      }
      return undefined;
    }
    return parsed.data;
  } catch (error) {
    errors.push({
      path: fileName,
      message: (error as Error).message,
      code: "copy_invalid_json",
    });
    return undefined;
  }
}

function validateReport(
  root: string,
  errors: PrototypePackageError[],
  warnings: string[],
  fileName = "design-report.json",
): PrototypeDesignReport | undefined {
  const reportPath = join(root, fileName);

  if (!existsSync(reportPath)) {
    warnings.push(`${fileName} is optional; continuing without a design summary.`);
    return undefined;
  }

  try {
    const parsed = DesignReportSchema.safeParse(readJson(reportPath));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          path: [fileName, ...issue.path.map(String)].join("."),
          message: issue.message,
          code: "design_report_invalid",
        });
      }
      return undefined;
    }
    if (parsed.data.qualityGateResult === "fail") {
      errors.push({
        path: `${fileName}.qualityGateResult`,
        message: "design quality gate failed; fix the prototype before building",
        code: "design_quality_gate_failed",
      });
    }
    return parsed.data as PrototypeDesignReport;
  } catch (error) {
    errors.push({
      path: fileName,
      message: (error as Error).message,
      code: "design_report_invalid_json",
    });
    return undefined;
  }
}

type OptionalEntryKind = "file" | "directory";

function validateOptionalEntry(
  root: string,
  name: string,
  kind: OptionalEntryKind,
  errors: PrototypePackageError[],
  warnings: string[],
): void {
  const path = join(root, name);
  const label = kind === "directory" ? `${name}/` : name;

  if (!existsSync(path)) {
    warnings.push(`${label} is optional; continuing without it.`);
    return;
  }

  const stats = statSync(path);
  const valid = kind === "file" ? stats.isFile() : stats.isDirectory();
  if (valid) return;

  errors.push({
    path: name,
    message:
      kind === "file"
        ? `${label} must be a file when present`
        : `${label} must be a directory when present`,
    code: kind === "file" ? "optional_file_invalid" : "assets_invalid",
  });
}

function validateScreenshots(
  root: string,
  errors: PrototypePackageError[],
  warnings: string[],
  requireScreenshots: boolean,
  directoryName = "screenshots",
): void {
  const screenshotsPath = join(root, directoryName);

  if (!existsSync(screenshotsPath) || !statSync(screenshotsPath).isDirectory()) {
    const message = `${directoryName}/ is required`;
    if (requireScreenshots) {
      errors.push({ path: directoryName, message, code: "screenshots_missing" });
    } else {
      warnings.push(message);
    }
    return;
  }

  const files = readdirSync(screenshotsPath).filter((file) => IMAGE_EXTENSIONS.test(file));
  if (files.length === 0) {
    const message = `${directoryName}/ has no image files`;
    if (requireScreenshots) {
      errors.push({ path: directoryName, message, code: "screenshots_empty" });
    } else {
      warnings.push(message);
    }
  }
}

export function validatePrototypePackage(
  inputRoot = "prototype",
  options: ValidatePrototypePackageOptions = {},
): PrototypePackageValidationResult {
  const root = resolve(inputRoot);
  const errors: PrototypePackageError[] = [];
  const warnings: string[] = [];
  const requireScreenshots = options.requireScreenshots ?? true;

  if (!existsSync(root)) {
    if (options.allowMissingRoot) {
      warnings.push(`prototype package not found at ${root}; skipping prototype validation.`);
      return { success: true, root, warnings };
    }

    errors.push({
      path: inputRoot,
      message: "prototype package is required",
      code: "prototype_root_missing",
    });
    return { success: false, root, errors, warnings };
  }

  const entryNames = new Set(["index.html"]);
  if (options.entry) entryNames.add(options.entry);

  for (const entryName of entryNames) {
    const entry = join(root, entryName);
    if (!existsSync(entry) || !statSync(entry).isFile()) {
      errors.push({
        path: entryName,
        message: "prototype entry HTML is required",
        code: "entry_missing",
      });
    }
  }

  validateOptionalEntry(root, "styles.css", "file", errors, warnings);
  validateOptionalEntry(root, "app.js", "file", errors, warnings);
  validateOptionalEntry(root, "assets", "directory", errors, warnings);

  const copyName = options.copy ?? "copy.json";
  const reportName = options.report ?? "design-report.json";
  const screenshotsName = options.screenshots ?? "screenshots";
  const copy = validateCopy(root, errors, copyName);
  if (copy && options.locales && options.locales.length > 0) {
    const resolution = resolvePrototypeCopy(copy, options);
    warnings.push(...resolution.warnings);
    errors.push(...resolution.errors);
  }
  const report = validateReport(root, errors, warnings, reportName);
  validateScreenshots(root, errors, warnings, requireScreenshots, screenshotsName);

  if (errors.length > 0) {
    return { success: false, root, errors, warnings };
  }

  return { success: true, root, warnings, copy, report };
}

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
  allowMissingRoot?: boolean;
  requireScreenshots?: boolean;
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

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|avif)$/i;

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function validateCopy(root: string, errors: PrototypePackageError[]): PrototypeCopy | undefined {
  const copyPath = join(root, "copy.json");

  if (!existsSync(copyPath)) {
    errors.push({
      path: "copy.json",
      message: "copy.json is required",
      code: "copy_missing",
    });
    return undefined;
  }

  try {
    const parsed = CopyFileSchema.safeParse(readJson(copyPath));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          path: ["copy.json", ...issue.path.map(String)].join("."),
          message: issue.message,
          code: "copy_invalid",
        });
      }
      return undefined;
    }
    return parsed.data;
  } catch (error) {
    errors.push({
      path: "copy.json",
      message: (error as Error).message,
      code: "copy_invalid_json",
    });
    return undefined;
  }
}

function validateReport(root: string, errors: PrototypePackageError[], warnings: string[]): PrototypeDesignReport | undefined {
  const reportPath = join(root, "design-report.json");

  if (!existsSync(reportPath)) {
    warnings.push("design-report.json is optional; continuing without a design summary.");
    return undefined;
  }

  try {
    const parsed = DesignReportSchema.safeParse(readJson(reportPath));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          path: ["design-report.json", ...issue.path.map(String)].join("."),
          message: issue.message,
          code: "design_report_invalid",
        });
      }
      return undefined;
    }
    if (parsed.data.qualityGateResult === "fail") {
      errors.push({
        path: "design-report.json.qualityGateResult",
        message: "design quality gate failed; fix the prototype before building",
        code: "design_quality_gate_failed",
      });
    }
    return parsed.data as PrototypeDesignReport;
  } catch (error) {
    errors.push({
      path: "design-report.json",
      message: (error as Error).message,
      code: "design_report_invalid_json",
    });
    return undefined;
  }
}

function validateScreenshots(
  root: string,
  errors: PrototypePackageError[],
  warnings: string[],
  requireScreenshots: boolean,
): void {
  const screenshotsPath = join(root, "screenshots");

  if (!existsSync(screenshotsPath) || !statSync(screenshotsPath).isDirectory()) {
    const message = "screenshots/ is required";
    if (requireScreenshots) {
      errors.push({ path: "screenshots", message, code: "screenshots_missing" });
    } else {
      warnings.push(message);
    }
    return;
  }

  const files = readdirSync(screenshotsPath).filter((file) => IMAGE_EXTENSIONS.test(file));
  if (files.length === 0) {
    const message = "screenshots/ has no image files";
    if (requireScreenshots) {
      errors.push({ path: "screenshots", message, code: "screenshots_empty" });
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

  const artefactsPath = join(root, "artefacts");
  if (!existsSync(artefactsPath) || !statSync(artefactsPath).isDirectory()) {
    errors.push({
      path: "artefacts",
      message: "artefacts/ is required",
      code: "artefacts_missing",
    });
  }

  const entry = join(root, options.entry ?? "artefacts/index.html");
  if (!existsSync(entry) || !statSync(entry).isFile()) {
    errors.push({
      path: "artefacts/index.html",
      message: "prototype entry HTML is required",
      code: "entry_missing",
    });
  }

  const copy = validateCopy(root, errors);
  const report = validateReport(root, errors, warnings);
  validateScreenshots(root, errors, warnings, requireScreenshots);

  if (errors.length > 0) {
    return { success: false, root, errors, warnings };
  }

  return { success: true, root, warnings, copy, report };
}

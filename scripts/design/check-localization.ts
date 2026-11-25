import { access, readFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import fg from "fast-glob";
import { normalizePageSpec } from "../../src/engine/normalizers/page-spec-v2";
import type { PageSpecV2 } from "../../src/engine/schemas";

export type LocalizationError = { path: string; message: string; code: string };

export type LocalizationOptions = {
  root?: string;
  spec: unknown;
};

export type LocalizationResult =
  | { success: true; warnings: string[] }
  | { success: false; errors: LocalizationError[]; warnings: string[] };

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

function localeRoute(path: string, locale: string): boolean {
  return path === `/${locale}` || path.startsWith(`/${locale}/`);
}

function routeErrors(spec: PageSpecV2): LocalizationError[] {
  const errors: LocalizationError[] = [];
  const { defaultLocale, locales } = spec.project;

  for (const route of spec.acceptance.routes) {
    if (locales.length === 1 && localeRoute(route, defaultLocale)) {
      errors.push({
        path: `acceptance.routes.${route}`,
        message: `Single-locale projects must not prefix routes with ${defaultLocale}.`,
        code: "locale_route_forbidden",
      });
    }
    if (locales.length > 1 && localeRoute(route, defaultLocale)) {
      errors.push({
        path: `acceptance.routes.${route}`,
        message: `The default locale ${defaultLocale} must not be prefixed.`,
        code: "default_locale_prefix_forbidden",
      });
    }
  }

  if (locales.length > 1) {
    for (const locale of locales.filter((value) => value !== defaultLocale)) {
      if (!spec.acceptance.routes.some((route) => localeRoute(route, locale))) {
        errors.push({
          path: "acceptance.routes",
          message: `Missing a route for locale ${locale}.`,
          code: "locale_route_missing",
        });
      }
    }
  }

  for (const [index, page] of spec.content.pages.entries()) {
    if (!localeRoute(page.path, defaultLocale)) continue;

    errors.push({
      path: `content.pages[${index}].path`,
      message:
        locales.length === 1
          ? `Single-locale projects must not prefix page paths with ${defaultLocale}.`
          : `The default locale ${defaultLocale} must not be prefixed in page paths.`,
      code:
        locales.length === 1 ? "locale_route_forbidden" : "default_locale_prefix_forbidden",
    });
  }

  return errors;
}

async function hreflangErrors(root: string): Promise<LocalizationError[]> {
  const files = await fg("src/{components,layouts,pages,config,static-data}/**/*.{astro,ts,tsx,js,jsx}", {
    cwd: root,
    absolute: true,
  });
  const errors: LocalizationError[] = [];

  for (const file of files) {
    const content = await readFile(file, "utf8");
    if (/hreflang/i.test(content)) {
      errors.push({
        path: file.slice(root.length + 1),
        message: "Single-locale projects must not emit hreflang.",
        code: "hreflang_forbidden",
      });
    }
  }

  return errors;
}

export async function checkLocalization(options: LocalizationOptions): Promise<LocalizationResult> {
  const root = resolve(options.root ?? process.cwd());
  const normalized = normalizePageSpec(options.spec);
  const warnings: string[] = [];

  if (!normalized.success) {
    return {
      success: false,
      warnings,
      errors: normalized.errors.map((error) => ({
        path: error.path,
        message: error.message,
        code: error.code,
      })),
    };
  }

  const spec = normalized.data;
  const errors = routeErrors(spec);
  const i18nPath = join(root, "src/i18n");

  if (spec.project.locales.length === 1) {
    if (await exists(i18nPath)) {
      errors.push({
        path: "src/i18n",
        message: "Single-locale projects must not create src/i18n.",
        code: "i18n_forbidden",
      });
    }
    errors.push(...(await hreflangErrors(root)));
  } else {
    for (const file of ["routing.ts", "locale.ts", "content.ts"]) {
      const path = join(i18nPath, file);
      if (!(await exists(path))) {
        errors.push({
          path: `src/i18n/${file}`,
          message: "Multi-locale projects require the i18n module.",
          code: "i18n_missing",
        });
      }
    }

    for (const locale of spec.project.locales) {
      const path = join(root, "src/static-data", locale, "site-content.ts");
      if (!(await exists(path))) {
        errors.push({
          path: `src/static-data/${locale}/site-content.ts`,
          message: `Missing copy module for locale ${locale}.`,
          code: "locale_content_missing",
        });
      }
    }
  }

  return errors.length === 0 ? { success: true, warnings } : { success: false, errors, warnings };
}

function parseArgs(argv: string[]): { specPath: string; root: string } {
  const args = [...argv];
  let specPath = "page-spec.json";
  let root = process.cwd();

  while (args.length > 0) {
    const arg = args.shift();
    if (arg === "--spec") specPath = args.shift() ?? specPath;
    else if (arg === "--root") root = args.shift() ?? root;
  }

  return { specPath, root };
}

async function main(): Promise<void> {
  const { specPath, root } = parseArgs(process.argv.slice(2));
  const absoluteSpec = isAbsolute(specPath) ? specPath : join(process.cwd(), specPath);
  const spec = JSON.parse(await readFile(absoluteSpec, "utf8")) as unknown;
  const result = await checkLocalization({ root, spec });

  for (const warning of result.warnings) console.warn(`warning: ${warning}`);

  if (!result.success) {
    for (const error of result.errors) console.error(`[${error.code}] ${error.path}: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  console.warn("localization checks passed");
}

const isCli = process.argv[1]?.endsWith("check-localization.ts") ?? false;
if (isCli) {
  void main();
}

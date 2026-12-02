import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { normalizePageSpec, pageLocaleForPath } from "../../src/engine/normalizers/page-spec-v2";
import type { FontAsset, PageSpecV2, PageV2 } from "../../src/engine/schemas";
import { withNotFoundContent } from "../../src/engine/validators/not-found-content";
import { localizeRemoteFonts, type FontFetch } from "./remote-fonts";
import { resolvePrototypeCopy, validatePrototypePackage } from "./prototype-package";

export type MaterializeError = { path: string; message: string; code: string };

export type MaterializeOptions = {
  root?: string;
  spec: unknown;
  prototypeRoot?: string;
  force?: boolean;
  dryRun?: boolean;
  fetchImpl?: FontFetch;
  confirmOverwrite?: (conflicts: readonly string[]) => Promise<boolean> | boolean;
};

export type MaterializeResult =
  | { success: true; files: string[]; warnings: string[] }
  | { success: false; errors: MaterializeError[]; warnings: string[] };

type GeneratedFile = { path: string; content: string };

function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

function pagesFor(spec: PageSpecV2): PageV2[] {
  if (spec.content.pages.length > 0) return spec.content.pages;

  return [
    {
      id: "index",
      path: "/",
      name: spec.project.name,
      type: "landing",
      sections: spec.content.sections,
    },
  ];
}

function legacyCopy(spec: PageSpecV2): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  const allSections = [
    ...spec.content.sections,
    ...spec.content.pages.flatMap((page) => page.sections),
  ];

  for (const section of allSections) {
    if (section.copy) copy[section.copyKey ?? section.id] = section.copy;
  }

  return copy;
}

const BASE_THEME_TOKENS: Record<string, string> = {
  "color.brand-primary": "#2563eb",
  "color.surface": "#ffffff",
  "color.surface-canvas": "#f8fafc",
  "color.content-primary": "#111827",
  "font.sans": "Inter, sans-serif",
  "font.body": "Inter, sans-serif",
};

function tokenName(key: string): string {
  if (key.startsWith("--")) return key;
  const normalized = key.replace(/\./g, "-").replace(/[^a-zA-Z0-9-]/g, "-");
  return `--${normalized}`;
}

function normalizeTokenUnits(value: string): string {
  return value.replace(/(-?\d*\.?\d+)px\b/gi, (match, raw: string) => {
    const pixels = Number.parseFloat(raw);
    if (!Number.isFinite(pixels)) return match;
    if (pixels === 0) return "0";
    const rem = Number((pixels / 16).toFixed(4));
    return `${rem}rem`;
  });
}

function flattenTokens(value: unknown, prefix = ""): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }

  const tokens: Record<string, string> = {};

  for (const [key, entry] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof entry === "string") {
      if (path === "source" || path === "measuredAt") continue;
      const mapped = path.startsWith("variables.")
        ? path.slice("variables.".length)
        : path.startsWith("colors.")
          ? `color.${path.slice("colors.".length)}`
          : path.startsWith("typography.") && path.endsWith(".raw")
            ? `font.${path.slice("typography.".length, -".raw".length)}`
            : path.startsWith("typography.")
              ? `font.${path.slice("typography.".length)}`
              : path;
      tokens[mapped] = entry;
      continue;
    }

    Object.assign(tokens, flattenTokens(entry, path));
  }

  return tokens;
}

function themeCss(tokens: Record<string, string>): string {
  const lines = Object.entries({ ...BASE_THEME_TOKENS, ...tokens }).map(
    ([key, value]) => `  ${tokenName(key)}: ${normalizeTokenUnits(value)};`,
  );

  return `@theme {\n${lines.join("\n")}\n}\n`;
}

function siteModule(spec: PageSpecV2, report: Record<string, unknown>): string {
  const tokens = flattenTokens(report.effectiveTokens ?? {});
  const accent =
    tokens["color.accent"] ?? tokens["color.primary"] ?? tokens["--primary"] ?? "#2563eb";
  const url = spec.project.baseUrl ?? spec.seo.canonical ?? "http://localhost:4321";
  const site = {
    name: spec.project.name,
    title: spec.seo.title,
    description: spec.seo.description,
    url,
    defaultLocale: spec.project.defaultLocale,
    locales: spec.project.locales,
    isMultilingual: spec.project.locales.length > 1,
    locale: spec.project.defaultLocale.replace("-", "_"),
    language: spec.project.defaultLocale,
    robots: spec.seo.robots,
    keywords: spec.seo.keywords,
    themeColor: accent,
    ogImage: {
      path: "/og.png",
      alt: spec.seo.title,
      width: 1200,
      height: 630,
      type: "image/png",
    },
    twitterCard: "summary_large_image",
  };

  return `export const site = ${JSON.stringify(site, null, 2)} as const;\n\nexport type SiteConfig = typeof site;\n\nexport function absoluteUrl(path: string): string {\n  return new URL(path, site.url).href;\n}\n`;
}

function contentModule(copy: Record<string, unknown>, importPrefix: string): string {
  return `import type { SiteContent } from "${importPrefix}/types";\n\nexport const siteContent = ${JSON.stringify(copy, null, 2)} as const satisfies SiteContent;\n`;
}

function pagesModule(pages: PageV2[], spec: PageSpecV2): string {
  const value = pages.map((page) => ({
    id: page.id,
    path: page.path,
    name: page.name,
    sections: page.sections.map((section) => section.id),
    locale: pageLocaleForPath(page.path, spec.project),
  }));

  return `import type { PageDefinition } from "./types";\n\nexport const pages = ${JSON.stringify(value, null, 2)} as const satisfies readonly PageDefinition[];\n\nexport const defaultPage = pages[0];\n`;
}

function routingModule(): string {
  return `import { site } from "../config/site";\n\nexport const locales = site.locales;\nexport const defaultLocale = site.defaultLocale;\nexport const isMultilingual = site.isMultilingual;\n\nexport type Locale = (typeof locales)[number];\n\nexport function isLocale(value: string): value is Locale {\n  return (locales as readonly string[]).includes(value);\n}\n\nexport function localeFromPath(path: string): Locale {\n  for (const locale of locales) {\n    if (locale === defaultLocale) continue;\n    if (path === \`/\${locale}\` || path.startsWith(\`/\${locale}/\`)) return locale;\n  }\n  return defaultLocale;\n}\n\nexport function localizePath(path: string, locale: Locale): string {\n  if (locale === defaultLocale) return path;\n  return path === "/" ? \`/\${locale}/\` : \`/\${locale}\${path}\`;\n}\n`;
}

function localeModule(): string {
  return `export { defaultLocale, isLocale, localeFromPath, locales } from "./routing";\nexport type { Locale } from "./routing";\n`;
}

function i18nContentModule(locales: readonly string[]): string {
  const imports = locales
    .map((locale, index) => {
      const identifier = `content${index}`;
      return `import ${identifier} from "../static-data/${locale}/site-content";`;
    })
    .join("\n");
  const entries = locales
    .map((locale, index) => `  ${JSON.stringify(locale)}: content${index},`)
    .join("\n");

  return `${imports}\nimport type { SiteContent } from "../static-data/types";\nimport { defaultLocale, isLocale } from "./routing";\n\nconst contentByLocale: Record<string, SiteContent> = {\n${entries}\n};\n\nexport function getContent(locale: string): SiteContent {\n  return contentByLocale[isLocale(locale) ? locale : defaultLocale] ?? contentByLocale[defaultLocale]!;\n}\n\nexport type { SiteContent };\n`;
}

type MaterializedFont = {
  source: string;
  target: string;
  fallbackSource: string;
};

type FontMaterialization = {
  css: string;
  copies: MaterializedFont[];
  errors: MaterializeError[];
};

function fontFormat(file: string): string {
  const extension = basename(file).split(".").pop()?.toLowerCase();
  if (extension === "woff2") return "woff2";
  if (extension === "woff") return "woff";
  if (extension === "ttf") return "truetype";
  if (extension === "otf") return "opentype";
  if (extension === "eot") return "embedded-opentype";
  return "woff2";
}

function targetFontPath(file: string): string {
  const normalized = file.replaceAll("\\", "/").replace(/^\/+/, "");
  if (normalized.startsWith("public/")) return normalized;
  if (normalized.startsWith(".workflow/fonts-cache/")) {
    return `public/fonts/${normalized.slice(".workflow/fonts-cache/".length)}`;
  }
  return `public/fonts/${normalized}`;
}

function sourceFontPath(file: string, root: string, prototypeRoot: string): string {
  const normalized = file.replaceAll("\\", "/").replace(/^\/+/, "");
  if (normalized.startsWith("public/") || normalized.startsWith(".workflow/")) {
    return join(root, normalized);
  }
  return join(prototypeRoot, normalized);
}

function cachedFontPath(file: string, root: string): string {
  const normalized = file.replaceAll("\\", "/").replace(/^\/+/, "");
  const relative = normalized.startsWith("public/fonts/")
    ? normalized.slice("public/fonts/".length)
    : normalized.startsWith(".workflow/fonts-cache/")
      ? normalized.slice(".workflow/fonts-cache/".length)
      : normalized;
  return join(root, ".workflow", "fonts-cache", relative);
}

function fontFaceRule(font: FontAsset, file: string, index: number): string {
  const weight = font.weights[index] ?? font.weights[0] ?? "400";
  const style = font.styles[index] ?? font.styles[0] ?? "normal";
  const target = targetFontPath(file);
  const url = `/${target.replace(/^public\//, "")}`;
  const unicodeRange = font.unicodeRanges[index];
  const rules = [
    "@font-face {",
    `  font-family: "${font.family}";`,
    `  font-style: ${style};`,
    `  font-weight: ${weight};`,
    "  font-display: swap;",
    ...(unicodeRange ? [`  unicode-range: ${unicodeRange};`] : []),
    `  src: url("${url}") format("${fontFormat(file)}");`,
    "}",
  ];

  return rules.join("\n");
}

function materializeFonts(
  fonts: readonly FontAsset[],
  options: { root: string; prototypeRoot: string },
): FontMaterialization {
  const copies: MaterializedFont[] = [];
  const errors: MaterializeError[] = [];
  const rules: string[] = [];
  const seen = new Set<string>();

  for (const font of fonts) {
    if (font.source === "remote") {
      errors.push({
        path: `designReference.fonts.${font.family}`,
        message: `Remote font "${font.family}" was not localized before materialization.`,
        code: "font_download_failed",
      });
      continue;
    }

    if (font.source !== "local") continue;

    if (font.files.length === 0) {
      errors.push({
        path: `designReference.fonts.${font.family}`,
        message: `Local font "${font.family}" declares no font files.`,
        code: "font_files_missing",
      });
      continue;
    }

    font.files.forEach((file, index) => {
      const target = targetFontPath(file);
      if (seen.has(target)) return;
      seen.add(target);

      const source = sourceFontPath(file, options.root, options.prototypeRoot);
      copies.push({
        source,
        target,
        fallbackSource: cachedFontPath(file, options.root),
      });
      rules.push(fontFaceRule(font, file, index));
    });
  }

  return { css: rules.join("\n"), copies, errors };
}

async function ensureGlobalTheme(
  root: string,
  tokens: Record<string, string>,
  fontCss: string,
): Promise<string> {
  const path = join(root, "src/styles/global.css");
  const tailwindImport = '@import "tailwindcss";';
  let current = (await exists(path)) ? await readFile(path, "utf8") : `${tailwindImport}\n`;

  current = current.replace(/@import\s+["']\.\/theme\.css["'];?\s*\n?/g, "");
  current = current.replace(
    /@import\s+(?:url\(\s*)?["']?https?:\/\/fonts\.googleapis\.com[^;]*;?\s*\n?/gi,
    "",
  );
  current = current.replace(/@font-face\s*\{[\s\S]*?\}\s*/g, "");
  current = current.replace(/@theme\s*\{[\s\S]*?\}\s*/g, "").trimEnd();

  if (!current.includes(tailwindImport)) {
    current = `${tailwindImport}\n${current}`;
  }

  return `${current}\n\n${fontCss ? `${fontCss}\n\n` : ""}${themeCss(tokens)}\n`;
}

export async function materializeContent(options: MaterializeOptions): Promise<MaterializeResult> {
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
  const { defaultLocale, locales } = spec.project;
  const hasNotFoundPage = await exists(join(root, "src", "pages", "404.astro"));
  let copy: Record<string, unknown>;
  let copyByLocale: Record<string, Record<string, unknown>>;
  let report: Record<string, unknown> = {};
  let prototypeRoot: string | undefined;

  if (spec.designReference.type === "prototype") {
    prototypeRoot = options.prototypeRoot
      ? isAbsolute(options.prototypeRoot)
        ? options.prototypeRoot
        : join(root, options.prototypeRoot)
      : join(root, spec.designReference.root);
    const packageResult = validatePrototypePackage(prototypeRoot, {
      entry: spec.designReference.entry,
      requireScreenshots: false,
    });

    if (!packageResult.success) {
      return { success: false, warnings: packageResult.warnings, errors: packageResult.errors };
    }

    warnings.push(...packageResult.warnings);

    const resolution = resolvePrototypeCopy(packageResult.copy ?? {}, {
      locales,
      defaultLocale,
    });
    warnings.push(...resolution.warnings);
    if (resolution.errors.length > 0) {
      return { success: false, warnings, errors: resolution.errors };
    }

    copyByLocale = resolution.locales;
    copy = copyByLocale[defaultLocale] ?? packageResult.copy ?? {};
    report = packageResult.report ?? {};
  } else {
    copy = legacyCopy(spec);
    if (Object.keys(copy).length === 0) {
      return {
        success: false,
        warnings,
        errors: [{ path: "copy", message: "No copy source found.", code: "copy_missing" }],
      };
    }
    copyByLocale = Object.fromEntries(locales.map((locale) => [locale, copy]));
  }

  for (const locale of locales) {
    copyByLocale[locale] = withNotFoundContent(
      copyByLocale[locale] ?? copy,
      spec.notFound,
      locale,
      defaultLocale,
      hasNotFoundPage,
    );
  }
  copy = copyByLocale[defaultLocale] ?? copy;

  if (Object.keys(copy).length === 0) {
    return {
      success: false,
      warnings,
      errors: [
        {
          path: "copy",
          message: `copy for locale "${defaultLocale}" is empty.`,
          code: "copy_missing",
        },
      ],
    };
  }

  const pages = pagesFor(spec);
  const files: GeneratedFile[] = [];
  const effectiveTokens = flattenTokens(report.effectiveTokens ?? {});
  let fontsForMaterialization =
    spec.designReference.type === "prototype" ? spec.designReference.fonts : [];

  if (fontsForMaterialization.some((font) => font.source === "remote")) {
    const localized = await localizeRemoteFonts({
      root,
      fonts: fontsForMaterialization,
      fetchImpl: options.fetchImpl,
    });
    if (localized.errors.length > 0) {
      return {
        success: false,
        warnings,
        errors: localized.errors.map((error) => ({
          path: error.path,
          message: error.message,
          code: error.code,
        })),
      };
    }
    fontsForMaterialization = localized.fonts;
  }

  const fontMaterialization =
    spec.designReference.type === "prototype" && prototypeRoot
      ? materializeFonts(fontsForMaterialization, { root, prototypeRoot })
      : { css: "", copies: [], errors: [] };

  if (fontMaterialization.errors.length > 0) {
    return { success: false, warnings, errors: fontMaterialization.errors };
  }

  const missingFontFiles: MaterializeError[] = [];
  for (const fontCopy of fontMaterialization.copies) {
    if (await exists(fontCopy.source)) continue;

    if (await exists(fontCopy.fallbackSource)) {
      fontCopy.source = fontCopy.fallbackSource;
      continue;
    }

    missingFontFiles.push({
      path: fontCopy.source,
      message: "Font file does not exist; add it to the prototype before materializing.",
      code: "font_file_missing",
    });
  }
  if (missingFontFiles.length > 0) {
    return { success: false, warnings, errors: missingFontFiles };
  }

  files.push({
    path: "src/static-data/site-content.ts",
    content: contentModule(copy, "."),
  });
  files.push({ path: "src/static-data/pages.ts", content: pagesModule(pages, spec) });
  files.push({ path: "src/config/site.ts", content: siteModule(spec, report) });

  if (locales.length > 1) {
    for (const locale of locales) {
      files.push({
        path: `src/static-data/${locale}/site-content.ts`,
        content: contentModule(copyByLocale[locale] ?? copy, ".."),
      });
    }
    files.push({ path: "src/i18n/routing.ts", content: routingModule() });
    files.push({ path: "src/i18n/locale.ts", content: localeModule() });
    files.push({ path: "src/i18n/content.ts", content: i18nContentModule(locales) });
  }

  const globalCss = await ensureGlobalTheme(root, effectiveTokens, fontMaterialization.css);
  files.push({ path: "src/styles/global.css", content: globalCss });

  if (options.dryRun) {
    return {
      success: true,
      warnings,
      files: [
        ...files.map((file) => file.path),
        ...fontMaterialization.copies.map((copy) => copy.target),
      ],
    };
  }

  const conflicts = options.force
    ? []
    : await Promise.all(
        files
          .filter((file) => file.path !== "src/styles/global.css")
          .map(async (file) => ((await exists(join(root, file.path))) ? file.path : undefined)),
      ).then((paths) => paths.filter((path): path is string => Boolean(path)));

  if (conflicts.length > 0) {
    const confirmed = options.confirmOverwrite ? await options.confirmOverwrite(conflicts) : false;
    if (!confirmed) {
      return {
        success: false,
        warnings,
        errors: conflicts.map((path) => ({
          path,
          message: "File exists; overwrite declined.",
          code: "file_exists",
        })),
      };
    }
  }

  for (const file of files) {
    const path = join(root, file.path);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.content, "utf8");
  }

  for (const fontCopy of fontMaterialization.copies) {
    const target = join(root, fontCopy.target);
    if (resolve(fontCopy.source) === resolve(target)) continue;
    await mkdir(dirname(target), { recursive: true });
    await copyFile(fontCopy.source, target);
  }

  return {
    success: true,
    warnings,
    files: [
      ...files.map((file) => file.path),
      ...fontMaterialization.copies.map((copy) => copy.target),
    ],
  };
}

function parseArgs(argv: string[]): MaterializeOptions & { specPath: string } {
  const args = [...argv];
  let specPath = "page-spec.json";
  let root = process.cwd();
  let prototypeRoot: string | undefined;
  let force = false;

  while (args.length > 0) {
    const arg = args.shift();
    if (arg === "--spec") specPath = args.shift() ?? specPath;
    else if (arg === "--root") root = args.shift() ?? root;
    else if (arg === "--prototype") prototypeRoot = args.shift();
    else if (arg === "--force") force = true;
    else if (arg === "--help" || arg === "-h") continue;
    else {
      throw new Error(`Unknown argument "${arg}". Run with --help to list the supported flags.`);
    }
  }

  return { specPath, root, prototypeRoot, force, spec: {} };
}

function materializeUsage(): string {
  return [
    "Usage: npm run content:materialize -- [options]",
    "",
    "Materializes copy, page definitions, site config, fonts and @font-face rules.",
    "If a generated file already exists, the command asks before overwriting it.",
    "",
    "Options:",
    "  --spec <file>       PageSpec path (default: page-spec.json)",
    "  --root <dir>        Project root (default: current directory)",
    "  --prototype <dir>   Prototype root (default: prototype)",
    "  --force             Overwrite generated files without asking",
    "  --help              Show this message",
  ].join("\n");
}

async function confirmOverwrite(conflicts: readonly string[]): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false;

  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const list = conflicts.map((path) => `  - ${path}`).join("\n");
    const answer = await readline.question(
      `These generated files already exist:\n${list}\nOverwrite them? (y/N) `,
    );
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    readline.close();
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.warn(materializeUsage());
    return;
  }

  const { specPath, ...options } = parseArgs(argv);
  const absoluteSpec = isAbsolute(specPath) ? specPath : join(process.cwd(), specPath);
  const spec = JSON.parse(await readFile(absoluteSpec, "utf8")) as unknown;
  const result = await materializeContent({ ...options, spec, confirmOverwrite });

  for (const warning of result.warnings) console.warn(`warning: ${warning}`);

  if (!result.success) {
    for (const error of result.errors)
      console.error(`[${error.code}] ${error.path}: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  for (const file of result.files) console.warn(`wrote ${file}`);
}

const isCli = process.argv[1]?.endsWith("materialize-content.ts") ?? false;
if (isCli) {
  void main();
}

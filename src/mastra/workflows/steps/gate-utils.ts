import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { load } from "cheerio";
import fg from "fast-glob";
import ts from "typescript";
import { PRODUCT_CODE_GLOBS, scanCodeQuality } from "../../../engine/checks/code-quality";
import { classifyFailure, type FailureSource } from "../../../engine/failures/failure";
import { resolvePreviewRoot } from "../../../../scripts/preview/preview-root.mjs";
import type {
  GateError,
  GateErrorDiagnostics,
  PageSpec,
  PageSpecV2,
} from "../../../engine/schemas";

export type ScanViolation = {
  file: string;
  rule: string;
  line: number;
  snippet: string;
};

const GATE_OUTPUT_LIMIT = 8000;
const IMPORT_SCAN_EXTENSIONS = /\.(astro|ts|tsx|js|jsx)$/;
const TOOLING_LIBRARIES = new Set(["@playwright/test", "tailwindcss", "vitest"]);
const PROTOTYPE_REFERENCE_PATTERN =
  /(?:from\s+|import\s*\(\s*|glob\s*\(\s*|src\s*=\s*|href\s*=\s*|url\(\s*)["']?[^"'\n)]*prototype\//i;

export type GateErrorInput = {
  gate: string;
  command?: string;
  error?: unknown;
  summary?: string;
  artifacts?: string[];
  diagnostics?: GateErrorDiagnostics;
  source?: FailureSource;
  attempt?: number;
};

function truncate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.length > GATE_OUTPUT_LIMIT
    ? `${value.slice(0, GATE_OUTPUT_LIMIT)}\n…output truncated`
    : value;
}

/**
 * Normalizes a child-process or step failure into the payload the repair loop
 * reads from `.workflow/gate-error.json`.
 */
export function toGateError(input: GateErrorInput): GateError {
  const value = input.error as
    | {
        message?: string;
        stdout?: string;
        stderr?: string;
        diagnostics?: GateErrorDiagnostics;
        code?: number | string;
        status?: number;
      }
    | undefined;
  const parts = (
    typeof input.error === "string" ? [input.error] : [value?.message, value?.stdout, value?.stderr]
  ).filter((part): part is string => Boolean(part));
  const summary = truncate(input.summary ?? parts.join("\n")) || "Gate failed.";
  const exitCode =
    typeof value?.code === "number"
      ? value.code
      : typeof value?.status === "number"
        ? value.status
        : undefined;
  const classification = classifyFailure({
    gate: input.gate,
    command: input.command,
    message: summary,
  });
  const diagnostics = input.diagnostics ?? value?.diagnostics;

  return {
    gate: input.gate,
    command: input.command,
    exitCode,
    summary,
    artifacts: input.artifacts ?? [],
    stdout: truncate(value?.stdout),
    stderr: truncate(value?.stderr),
    ...(diagnostics ? { diagnostics } : {}),
    source: input.source ?? classification.source,
    attempt: input.attempt,
    recordedAt: new Date().toISOString(),
  };
}

export function existingArtifacts(worktreePath: string, candidates: string[]): string[] {
  return candidates.filter((candidate) => existsSync(join(worktreePath, candidate)));
}

type ImportRef = {
  specifier: string;
  line: number;
};

function isRelativeOrAlias(specifier: string): boolean {
  return (
    specifier.startsWith(".") ||
    specifier.startsWith("/") ||
    specifier.startsWith("@/") ||
    specifier.startsWith("~/") ||
    specifier.startsWith("node:") ||
    specifier.startsWith("astro:")
  );
}

function getPackageName(specifier: string): string | null {
  if (isRelativeOrAlias(specifier)) return null;

  if (specifier.startsWith("@")) {
    const [scope, name] = specifier.split("/");
    return name ? `${scope}/${name}` : scope;
  }

  return specifier.split("/")[0] ?? null;
}

function extractAstroImports(content: string): ImportRef[] {
  const refs: ImportRef[] = [];
  const patterns = [
    /import\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
    /export\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
    /require\(\s*["']([^"']+)["']\s*\)/g,
  ];

  content.split(/\r?\n/).forEach((line, index) => {
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(line)) !== null) {
        refs.push({ specifier: match[1] ?? "", line: index + 1 });
      }
    }
  });

  return refs;
}

function extractImports(content: string, file: string): ImportRef[] {
  if (file.endsWith(".astro")) return extractAstroImports(content);

  const scriptKind = file.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : file.endsWith(".jsx")
      ? ts.ScriptKind.JSX
      : file.endsWith(".js")
        ? ts.ScriptKind.JS
        : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, scriptKind);
  const refs: ImportRef[] = [];

  const add = (node: ts.Node, specifier: string): void => {
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    refs.push({ specifier, line });
  };

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      add(node, node.moduleSpecifier.text);
    }

    if (ts.isCallExpression(node)) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      const first = node.arguments[0];
      if ((isDynamicImport || isRequire) && first && ts.isStringLiteral(first)) {
        add(node, first.text);
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(source);
  return refs;
}

function relativeToWorktree(worktreePath: string, file: string): string {
  const normalized = file.replaceAll("\\", "/");
  const root = worktreePath.replaceAll("\\", "/");
  return normalized.startsWith(`${root}/`) ? normalized.slice(root.length + 1) : normalized;
}

export async function scanCode(
  worktreePath: string,
  allowedLibraries: string[],
): Promise<ScanViolation[]> {
  const files = await fg([...PRODUCT_CODE_GLOBS], {
    cwd: worktreePath,
    absolute: true,
    onlyFiles: true,
    ignore: ["node_modules/**", "dist/**", ".astro/**", ".mastra/**", ".workflow/**"],
  });
  const allowed = new Set(allowedLibraries);
  const violations: ScanViolation[] = [];

  for (const file of files) {
    if (!IMPORT_SCAN_EXTENSIONS.test(file)) continue;
    const content = await readFile(file, "utf8");
    const relative = relativeToWorktree(worktreePath, file);

    for (const ref of extractImports(content, file)) {
      const pkg = getPackageName(ref.specifier);
      if (!pkg || allowed.has(pkg) || pkg.startsWith("astro") || TOOLING_LIBRARIES.has(pkg)) {
        continue;
      }
      violations.push({
        file: relative,
        rule: "unapproved-library",
        line: ref.line,
        snippet: ref.specifier,
      });
    }

    const prototypeReference = PROTOTYPE_REFERENCE_PATTERN.exec(content);
    if (prototypeReference) {
      violations.push({
        file: relative,
        rule: "prototype-runtime-reference",
        line: content.slice(0, prototypeReference.index).split("\n").length,
        snippet: prototypeReference[0].trim(),
      });
    }
  }

  const quality = await scanCodeQuality({ root: worktreePath });
  for (const violation of quality.violations) {
    violations.push({
      file: violation.file,
      rule: violation.rule,
      line: violation.line,
      snippet: violation.message || violation.snippet,
    });
  }

  return violations;
}

function resolveHtmlPath(worktreePath: string, pagePath: string): string | undefined {
  const clean = pagePath === "/" ? "" : pagePath.replace(/^\/+|\/+$/g, "");
  const candidates = [
    join(worktreePath, "dist", clean, "index.html"),
    join(worktreePath, "dist", "client", clean, "index.html"),
    join(worktreePath, "dist", `${clean}.html`),
    join(worktreePath, "dist", "client", `${clean}.html`),
  ];

  return candidates.find((candidate) => existsSync(candidate));
}

function lineOf(content: string, needle: string): number {
  const index = content.indexOf(needle);
  if (index < 0) return 1;
  return content.slice(0, index).split("\n").length;
}

export async function scanSeo(
  worktreePath: string,
  pageSpec: PageSpec | PageSpecV2,
): Promise<ScanViolation[]> {
  type SeoPage = {
    path: string;
    seo?: { title?: string; description?: string; canonical?: string };
  };

  const declaredPages = (pageSpec.content?.pages ?? []) as SeoPage[];
  const pages: SeoPage[] = declaredPages.length > 0 ? declaredPages : [{ path: "/" }];
  const project = pageSpec.project as
    { defaultLocale?: string; language?: string; locales?: string[] } | undefined;
  const defaultLocale = project?.defaultLocale ?? project?.language ?? "en";
  const locales =
    project?.locales && project.locales.length > 0 ? project.locales : [defaultLocale];
  const hasFullSpec = Boolean(pageSpec.project && pageSpec.content);
  const structuredData = pageSpec.seo?.structuredData ?? [];
  const violations: ScanViolation[] = [];

  for (const page of pages) {
    const htmlPath = resolveHtmlPath(worktreePath, page.path);
    if (!htmlPath) {
      violations.push({
        file: page.path,
        rule: "seo-html-missing",
        line: 1,
        snippet: page.path,
      });
      continue;
    }

    const content = await readFile(htmlPath, "utf8");
    const file = relativeToWorktree(worktreePath, htmlPath);
    const $ = load(content);
    const isHome = page.path === "/";
    const expectedSeo = page.seo ?? (isHome ? pageSpec.seo : undefined);
    const push = (rule: string, line: number, snippet: string): void => {
      violations.push({ file, rule, line, snippet });
    };

    const title = $("head title").first().text().trim();
    if (!title) {
      push("seo-title-missing", 1, "<title>");
    } else if (expectedSeo?.title && title !== expectedSeo.title) {
      push("seo-title-mismatch", lineOf(content, "<title"), title);
    }

    const description = $('meta[name="description"]').attr("content")?.trim();
    if (!description) {
      push("seo-description-missing", lineOf(content, 'name="description"'), "meta description");
    } else if (expectedSeo?.description && description !== expectedSeo.description) {
      push("seo-description-mismatch", lineOf(content, 'name="description"'), description);
    }

    if (expectedSeo?.canonical) {
      const canonical = $('link[rel="canonical"]').attr("href");
      if (!canonical) {
        push("seo-canonical-missing", lineOf(content, 'rel="canonical"'), expectedSeo.canonical);
      } else if (canonical !== expectedSeo.canonical) {
        push("seo-canonical-mismatch", lineOf(content, 'rel="canonical"'), canonical);
      }
    }

    if (!$('meta[property="og:title"]').attr("content")) {
      push("seo-og-title-missing", lineOf(content, "og:title"), "og:title");
    }
    if (!$('meta[property="og:description"]').attr("content")) {
      push("seo-og-description-missing", lineOf(content, "og:description"), "og:description");
    }
    if (!$('meta[name="twitter:card"]').attr("content")) {
      push("seo-twitter-card-missing", lineOf(content, "twitter:card"), "twitter:card");
    }

    if (hasFullSpec) {
      const ogImage = $('meta[property="og:image"]').attr("content");
      if (!ogImage) {
        push("seo-og-image-missing", lineOf(content, "og:image"), "og:image");
      } else if (!/^https?:\/\//.test(ogImage)) {
        push("seo-og-image-relative", lineOf(content, "og:image"), ogImage);
      }
    }

    const h1Count = $("h1").length;
    if (h1Count !== 1) {
      push("seo-h1-count", lineOf(content, "<h1"), String(h1Count));
    }

    $("img").each((_, element) => {
      if (!$(element).attr("alt") && $(element).attr("alt") !== "") {
        const src = $(element).attr("src") ?? "";
        push(
          "seo-img-alt-missing",
          lineOf(content, "<img"),
          `Image "${src}" has no alt attribute (use alt="" for decorative images)`,
        );
      }
    });

    const lang = $("html").attr("lang");
    if (!lang) {
      push("seo-lang-missing", 1, "<html>");
    } else if (lang.split("-")[0]?.toLowerCase() !== defaultLocale.split("-")[0]?.toLowerCase()) {
      push("seo-lang-mismatch", lineOf(content, "<html"), lang);
    }

    if (hasFullSpec) {
      const alternates = $('link[rel="alternate"][hreflang]');
      if (locales.length === 1 && alternates.length > 0) {
        push("seo-hreflang-forbidden", lineOf(content, "hreflang"), "hreflang");
      } else if (locales.length > 1) {
        for (const locale of [...locales, "x-default"]) {
          const found = alternates
            .toArray()
            .some((element) => $(element).attr("hreflang") === locale);
          if (!found) {
            push("seo-hreflang-missing", lineOf(content, "hreflang"), locale);
          }
        }
      }

      const jsonLd = $('script[type="application/ld+json"]');
      if (structuredData.length > 0 && jsonLd.length === 0) {
        push("seo-jsonld-missing", lineOf(content, "application/ld+json"), "JSON-LD");
      }
      jsonLd.each((_, element) => {
        try {
          JSON.parse($(element).text());
        } catch {
          push("seo-jsonld-invalid", lineOf(content, "application/ld+json"), "JSON-LD");
        }
      });
    }
  }

  if (hasFullSpec) {
    const builtRoot = resolvePreviewRoot(worktreePath);
    const sitemapPath = join(builtRoot, "sitemap.xml");
    if (!existsSync(sitemapPath)) {
      violations.push({
        file: "dist/sitemap.xml",
        rule: "seo-sitemap-missing",
        line: 1,
        snippet: "",
      });
    } else {
      const sitemap = await readFile(sitemapPath, "utf8");
      for (const route of new Set(pages.map((page) => page.path))) {
        if (!sitemap.includes(route)) {
          violations.push({
            file: "dist/sitemap.xml",
            rule: "seo-sitemap-route-missing",
            line: 1,
            snippet: route,
          });
        }
      }
    }

    const robotsPath = join(builtRoot, "robots.txt");
    if (!existsSync(robotsPath)) {
      violations.push({
        file: "dist/robots.txt",
        rule: "seo-robots-missing",
        line: 1,
        snippet: "",
      });
    } else {
      const robots = await readFile(robotsPath, "utf8");
      if (!/^Sitemap:\s*https?:\/\//im.test(robots)) {
        violations.push({
          file: "dist/robots.txt",
          rule: "seo-robots-sitemap",
          line: 1,
          snippet: "",
        });
      }
    }

    const notFoundPath = join(builtRoot, "404.html");
    if (!existsSync(notFoundPath)) {
      violations.push({ file: "dist/404.html", rule: "seo-404-missing", line: 1, snippet: "" });
    } else {
      const notFound = await readFile(notFoundPath, "utf8");
      if (!/noindex/i.test(notFound)) {
        violations.push({ file: "dist/404.html", rule: "seo-404-indexable", line: 1, snippet: "" });
      }
    }

    const manifestPath = join(builtRoot, "site.webmanifest");
    if (!existsSync(manifestPath)) {
      violations.push({
        file: "dist/site.webmanifest",
        rule: "seo-manifest-missing",
        line: 1,
        snippet: "",
      });
    } else {
      try {
        JSON.parse(await readFile(manifestPath, "utf8"));
      } catch {
        violations.push({
          file: "dist/site.webmanifest",
          rule: "seo-manifest-invalid",
          line: 1,
          snippet: "",
        });
      }
    }
  }

  return violations;
}

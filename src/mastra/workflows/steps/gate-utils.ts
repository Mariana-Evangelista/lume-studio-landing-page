import fg from "fast-glob";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as cheerio from "cheerio";
import type { PageSpec } from "../../../engine/schemas";

type ScanViolation = { file: string; rule: string; line: number; snippet: string };

const STYLE_TAG_PATTERN = new RegExp(String.raw`<\s*style\b`, "i");
const INLINE_STYLE_PATTERN = new RegExp(String.raw`\sstyle\s*=\s*["']`, "i");

export async function scanCode(worktreePath: string, allowedLibraries: string[]): Promise<ScanViolation[]> {
  const violations: ScanViolation[] = [];

  const files = await fg(["**/*.{astro,ts,tsx,js,jsx}"], {
    cwd: worktreePath,
    // Only rendered application code is subject to the style/import rules.
    // Dependencies (including nested installs such as studio/node_modules) and
    // build tooling that emits HTML strings for image rendering are excluded.
    ignore: [
      "**/node_modules/**",
      "dist/**",
      "**/dist/**",
      ".astro/**",
      ".mastra/**",
      ".opencode/**",
      "scripts/**",
    ],
    followSymbolicLinks: false,
    absolute: true,
  });

  for (const file of files) {
    const content = await readFile(file, "utf-8");
    const lines = content.split("\n");

    lines.forEach((line, index) => {
      const lineNumber = index + 1;

      if (STYLE_TAG_PATTERN.test(line)) {
        violations.push({
          file: file.replace(worktreePath, "").replace(/^[\\/]/, ""),
          rule: "no-style-tag",
          line: lineNumber,
          snippet: line.trim(),
        });
      }

      if (INLINE_STYLE_PATTERN.test(line)) {
        violations.push({
          file: file.replace(worktreePath, "").replace(/^[\\/]/, ""),
          rule: "no-inline-style",
          line: lineNumber,
          snippet: line.trim(),
        });
      }

      const importMatch = line.match(/(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/);
      if (importMatch) {
        const pkg = importMatch[1];

        if (!pkg.startsWith(".") && !pkg.startsWith("@/") && !pkg.startsWith("node:")) {
          const pkgName = pkg.startsWith("@")
            ? pkg.split("/").slice(0, 2).join("/")
            : pkg.split("/")[0];

          if (!allowedLibraries.includes(pkgName) && !pkgName.startsWith("astro")) {
            violations.push({
              file: file.replace(worktreePath, "").replace(/^[\\/]/, ""),
              rule: "unapproved-library",
              line: lineNumber,
              snippet: line.trim(),
            });
          }
        }
      }
    });
  }

  return violations;
}

const resolveHtmlPath = (
  worktreePath: string,
  pagePath: string,
): string | null => {
  const normalized =
    pagePath === "/" ? "" : pagePath.replace(/^\//, "").replace(/\/$/, "");
  const relative = normalized ? `${normalized}/index.html` : "index.html";
  const flatRelative = relative.replace(/\/index\.html$/, ".html");
  const candidates = [
    join(worktreePath, "dist", relative),
    join(worktreePath, "dist", "client", relative),
    join(worktreePath, "dist", flatRelative),
    join(worktreePath, "dist", "client", flatRelative),
  ];

  return candidates.find((candidate) => existsSync(candidate)) ?? null;
};

const relativeToWorktree = (worktreePath: string, file: string): string =>
  file.slice(worktreePath.length + 1).replace(/\\/g, "/");

export async function scanSeo(worktreePath: string, pageSpec: PageSpec): Promise<ScanViolation[]> {
  const violations: ScanViolation[] = [];

  const pages =
    pageSpec.content?.pages?.length > 0
      ? pageSpec.content.pages.map((page) => ({
          path: page.path,
          seo: page.seo,
        }))
      : [{ path: "/", seo: undefined }];

  for (const page of pages) {
    const htmlPath = resolveHtmlPath(worktreePath, page.path);

    if (!htmlPath) {
      violations.push({
        file: `dist${page.path === "/" ? "/index.html" : `${page.path.replace(/\/$/, "")}/index.html`}`,
        rule: "seo-html-missing",
        line: 0,
        snippet: `HTML for page "${page.path}" not found. The build may have failed.`,
      });
      continue;
    }

    const html = await readFile(htmlPath, "utf-8");
    const $ = cheerio.load(html);
    const file = relativeToWorktree(worktreePath, htmlPath);
    const isHome = page.path === "/";
    const expectedTitle =
      page.seo?.title ?? (isHome ? pageSpec.seo.title : undefined);
    const expectedDescription =
      page.seo?.description ?? (isHome ? pageSpec.seo.description : undefined);
    const expectedCanonical =
      page.seo?.canonical ?? (isHome ? pageSpec.seo.canonical : undefined);

    const title = $("title").text().trim();
    if (!title) {
      violations.push({
        file,
        rule: "seo-title-missing",
        line: 0,
        snippet: "<title> is missing or empty",
      });
    } else if (expectedTitle && title !== expectedTitle) {
      violations.push({
        file,
        rule: "seo-title-mismatch",
        line: 0,
        snippet: `Expected: "${expectedTitle}", found: "${title}"`,
      });
    }

    const description = $('meta[name="description"]').attr("content")?.trim();
    if (!description) {
      violations.push({
        file,
        rule: "seo-description-missing",
        line: 0,
        snippet: "Meta description is missing",
      });
    } else if (expectedDescription && description !== expectedDescription) {
      violations.push({
        file,
        rule: "seo-description-mismatch",
        line: 0,
        snippet: `Expected: "${expectedDescription}", found: "${description}"`,
      });
    }

    if (expectedCanonical) {
      const canonical = $('link[rel="canonical"]').attr("href")?.trim();

      if (!canonical) {
        violations.push({
          file,
          rule: "seo-canonical-missing",
          line: 0,
          snippet: "Canonical URL is missing",
        });
      } else if (canonical !== expectedCanonical) {
        violations.push({
          file,
          rule: "seo-canonical-mismatch",
          line: 0,
          snippet: `Expected: "${expectedCanonical}", found: "${canonical}"`,
        });
      }
    }

    if (!$('meta[property="og:title"]').attr("content")) {
      violations.push({
        file,
        rule: "seo-og-title-missing",
        line: 0,
        snippet: "og:title is missing",
      });
    }

    if (!$('meta[property="og:description"]').attr("content")) {
      violations.push({
        file,
        rule: "seo-og-description-missing",
        line: 0,
        snippet: "og:description is missing",
      });
    }

    if (!$('meta[name="twitter:card"]').attr("content")) {
      violations.push({
        file,
        rule: "seo-twitter-card-missing",
        line: 0,
        snippet: "twitter:card is missing",
      });
    }

    const h1Count = $("h1").length;
    if (h1Count !== 1) {
      violations.push({
        file,
        rule: "seo-h1-count",
        line: 0,
        snippet: `Expected 1 <h1>, found ${h1Count}`,
      });
    }

    $("img").each((_, el) => {
      const alt = $(el).attr("alt");
      const src = $(el).attr("src") || "unknown";

      if (alt === undefined) {
        violations.push({
          file,
          rule: "seo-img-alt-missing",
          line: 0,
          snippet: `Image "${src}" has no alt attribute (use alt="" for decorative images)`,
        });
      }
    });
  }

  return violations;
}
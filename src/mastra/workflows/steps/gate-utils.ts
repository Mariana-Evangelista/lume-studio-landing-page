import fg from "fast-glob";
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
    ignore: ["node_modules/**", "dist/**", ".astro/**", ".mastra/**"],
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

export async function scanSeo(worktreePath: string, pageSpec: PageSpec): Promise<ScanViolation[]> {
  const violations: ScanViolation[] = [];

  const htmlPath = join(worktreePath, "dist", "index.html");
  let html: string;

  try {
    html = await readFile(htmlPath, "utf-8");
  } catch {
    try {
      html = await readFile(join(worktreePath, "dist", "client", "index.html"), "utf-8");
    } catch {
      violations.push({
        file: "dist/index.html",
        rule: "seo-html-missing",
        line: 0,
        snippet: "HTML file not found. The build may have failed.",
      });
      return violations;
    }
  }

  const $ = cheerio.load(html);

  const title = $("title").text().trim();
  if (!title) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-title-missing",
      line: 0,
      snippet: "<title> is missing or empty",
    });
  } else if (pageSpec?.seo?.title && title !== pageSpec.seo.title) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-title-mismatch",
      line: 0,
      snippet: `Expected: "${pageSpec.seo.title}", found: "${title}"`,
    });
  }

  const description = $('meta[name="description"]').attr("content")?.trim();
  if (!description) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-description-missing",
      line: 0,
      snippet: "Meta description is missing",
    });
  } else if (pageSpec?.seo?.description && description !== pageSpec.seo.description) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-description-mismatch",
      line: 0,
      snippet: `Expected: "${pageSpec.seo.description}", found: "${description}"`,
    });
  }

  if (pageSpec?.seo?.canonical) {
    const canonical = $('link[rel="canonical"]').attr("href")?.trim();

    if (!canonical) {
      violations.push({
        file: "dist/index.html",
        rule: "seo-canonical-missing",
        line: 0,
        snippet: "Canonical URL is missing",
      });
    } else if (canonical !== pageSpec.seo.canonical) {
      violations.push({
        file: "dist/index.html",
        rule: "seo-canonical-mismatch",
        line: 0,
        snippet: `Expected: "${pageSpec.seo.canonical}", found: "${canonical}"`,
      });
    }
  }

  if (!$('meta[property="og:title"]').attr("content")) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-og-title-missing",
      line: 0,
      snippet: "og:title is missing",
    });
  }

  if (!$('meta[property="og:description"]').attr("content")) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-og-description-missing",
      line: 0,
      snippet: "og:description is missing",
    });
  }

  if (!$('meta[name="twitter:card"]').attr("content")) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-twitter-card-missing",
      line: 0,
      snippet: "twitter:card is missing",
    });
  }

  const h1Count = $("h1").length;
  if (h1Count !== 1) {
    violations.push({
      file: "dist/index.html",
      rule: "seo-h1-count",
      line: 0,
      snippet: `Expected 1 <h1>, found ${h1Count}`,
    });
  }

  $("img").each((_, el) => {
    const alt = $(el).attr("alt");
    const src = $(el).attr("src") || "unknown";

    if (alt === undefined || alt.trim() === "") {
      violations.push({
        file: "dist/index.html",
        rule: "seo-img-alt-missing",
        line: 0,
        snippet: `Image "${src}" is missing an alt attribute`,
      });
    }
  });

  return violations;
}

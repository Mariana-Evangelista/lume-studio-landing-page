import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fg from "fast-glob";

export type SecurityError = { path: string; message: string; code: string };
export type SecurityResult =
  | { success: true; warnings: string[] }
  | { success: false; errors: SecurityError[]; warnings: string[] };

const REQUIRED_HEADERS = [
  "Strict-Transport-Security",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "Permissions-Policy",
  "X-Frame-Options",
];

function extractCsp(html: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/http-equiv\s*=\s*["']content-security-policy["']/i.test(tag)) {
      continue;
    }

    const content =
    tag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ??
    tag.match(/content\s*=\s*'([^']*)'/i)?.[1];
    if (content) {
      return content;
    }
  }

  return undefined;
}

function hasHeader(content: string, header: string): boolean {
  return new RegExp(`^\\s*${header}\\s*:`, "im").test(content);
}

function isPrivateRoute(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^dist\//, "");
  return (
    normalized.startsWith("preview/") ||
    normalized === "admin.html" ||
    normalized === "admin/index.html"
  );
}

function hasRobotsNoindex(html: string): boolean {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/name\s*=\s*["']robots["']/i.test(tag)) continue;
    if (/content\s*=\s*["'][^"']*noindex/i.test(tag)) return true;
  }
  return false;
}

export async function checkSecurity(options: { root?: string } = {}): Promise<SecurityResult> {
  const root = resolve(options.root ?? process.cwd());
  const dist = join(root, "dist");
  const errors: SecurityError[] = [];
  const warnings: string[] = [];

  const htmlFiles = existsSync(dist)
    ? await fg("**/*.html", { cwd: dist, absolute: true })
    : [];

  if (htmlFiles.length === 0) {
    errors.push({
      path: "dist",
      message: "No built HTML found. Run npm run build first.",
      code: "html_missing",
    });
  }

  for (const file of htmlFiles) {
    const html = await readFile(file, "utf8");
    const relative = file.slice(root.length + 1);
    const csp = extractCsp(html);

    if (!csp) {
      errors.push({
        path: relative,
        message: "Missing Content-Security-Policy meta tag.",
        code: "csp_missing",
      });
      continue;
    }

    if (/unsafe-inline/i.test(csp)) {
      errors.push({
        path: relative,
        message: "CSP contains 'unsafe-inline'.",
        code: "csp_unsafe_inline",
      });
    }

    if (!/default-src\s+'self'/i.test(csp)) {
      errors.push({
        path: relative,
        message: "CSP must include default-src 'self'.",
        code: "csp_default_src",
      });
    }

    if (!/object-src\s+'none'/i.test(csp)) {
      errors.push({
        path: relative,
        message: "CSP must include object-src 'none'.",
        code: "csp_object_src",
      });
    }

    if (isPrivateRoute(relative) && !hasRobotsNoindex(html)) {
      errors.push({
        path: relative,
        message: "Preview and editorial routes must render a noindex robots directive.",
        code: "private_route_indexable",
      });
    }
  }

  const headersPath = join(root, "public", "_headers");
  if (!existsSync(headersPath)) {
    errors.push({
      path: "public/_headers",
      message: "Missing static-host security and cache headers.",
      code: "headers_missing",
    });
  } else {
    const headers = await readFile(headersPath, "utf8");

    for (const header of REQUIRED_HEADERS) {
      if (!hasHeader(headers, header)) {
        errors.push({
          path: "public/_headers",
          message: `Missing security header: ${header}.`,
          code: "header_missing",
        });
      }
    }

    if (!/max-age=31536000[^\n]*immutable/i.test(headers)) {
      errors.push({
        path: "public/_headers",
        message: "Missing immutable one-year cache for hashed assets.",
        code: "cache_hashed_assets",
      });
    }

    if (!/max-age=604800/i.test(headers)) {
      errors.push({
        path: "public/_headers",
        message: "Missing one-week cache for fonts.",
        code: "cache_fonts",
      });
    }

    if (!/no-cache/i.test(headers)) {
      errors.push({
        path: "public/_headers",
        message: "Missing no-cache policy for HTML.",
        code: "cache_html",
      });
    }
  }

  if (errors.length > 0) {
    return { success: false, errors, warnings };
  }

  return { success: true, warnings };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const root = rootIndex >= 0 ? args[rootIndex + 1] : process.cwd();
  const result = await checkSecurity({ root });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    console.warn("Security and cache checks passed.");
  } else {
    for (const error of result.errors) {
      console.error(`[${error.code}] ${error.path}: ${error.message}`);
    }
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}

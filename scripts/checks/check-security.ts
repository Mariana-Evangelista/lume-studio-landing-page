import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fg from "fast-glob";
import { resolvePreviewRoot } from "../preview/preview-root.mjs";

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
      tag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/content\s*=\s*'([^']*)'/i)?.[1];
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
  const normalized = relativePath.replace(/\\/g, "/");
  return /(^|\/)preview\//.test(normalized) || isAdminRoute(normalized);
}

function isAdminRoute(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/");
  return /(?:^|\/)admin(?:\/index\.html|\.html)$/.test(normalized);
}

function directives(csp: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const part of csp.split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) result.set(name.toLowerCase(), values.join(" "));
  }
  return result;
}

function directiveValue(map: Map<string, string>, name: string): string {
  return map.get(name) ?? map.get("default-src") ?? "";
}

function headerBlock(headers: string, route: string): string {
  const lines = headers.split(/\r?\n/);
  const start = lines.findIndex((line) => {
    const value = line.trim();
    return value === route || value === `${route}/*`;
  });
  if (start < 0) return "";

  let end = start + 1;
  while (end < lines.length && !/^\S/.test(lines[end] ?? "")) end += 1;
  return lines.slice(start + 1, end).join("\n");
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
  const dist = resolvePreviewRoot(root);
  const errors: SecurityError[] = [];
  const warnings: string[] = [];

  let sanityEnabled = false;
  let deploymentAdapter: string | undefined;
  const specPath = join(root, "page-spec.json");
  if (existsSync(specPath)) {
    try {
      const spec = JSON.parse(await readFile(specPath, "utf8")) as {
        integrations?: { sanity?: unknown } | null;
        deployment?: { adapter?: string } | null;
      };
      sanityEnabled = Boolean(spec.integrations?.sanity);
      deploymentAdapter = spec.deployment?.adapter;
    } catch {
      sanityEnabled = false;
    }
  }

  const htmlFiles = existsSync(dist) ? await fg("**/*.html", { cwd: dist, absolute: true }) : [];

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
    const adminRoute = isAdminRoute(relative);

    if (!csp) {
      errors.push({
        path: relative,
        message: "Missing Content-Security-Policy meta tag.",
        code: "csp_missing",
      });
      continue;
    }

    const cspDirectives = directives(csp);
    const scriptSource = directiveValue(cspDirectives, "script-src");
    const styleSource = directiveValue(cspDirectives, "style-src");

    if (/unsafe-inline/i.test(scriptSource)) {
      errors.push({
        path: relative,
        message: "CSP script-src contains 'unsafe-inline'.",
        code: "csp_unsafe_inline",
      });
    }

    if (!adminRoute && /unsafe-inline/i.test(styleSource)) {
      errors.push({
        path: relative,
        message: "CSP style-src contains 'unsafe-inline' outside the editorial route.",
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

    if (adminRoute) {
      if (!/unsafe-inline/i.test(styleSource)) {
        errors.push({
          path: relative,
          message: "The editorial route must allow the Studio inline styles in style-src.",
          code: "csp_admin_styles",
        });
      }
      if (
        !/sanity\.io/i.test(directiveValue(cspDirectives, "connect-src")) ||
        !/sanity\.io/i.test(directiveValue(cspDirectives, "img-src")) ||
        !/sanity\.io/i.test(scriptSource)
      ) {
        errors.push({
          path: relative,
          message:
            "The editorial route CSP must allow the Sanity API, CDN images and Studio scripts.",
          code: "csp_admin_sanity",
        });
      }
    }
  }

  const headersPath = join(root, "public", "_headers");
  const hostHeadersPath = join(root, ".vercel", "output", "config.json");
  let headers: string | null = null;
  let headersSource = "public/_headers";

  if (deploymentAdapter && existsSync(hostHeadersPath)) {
    try {
      const config = JSON.parse(await readFile(hostHeadersPath, "utf8")) as {
        headers?: Array<{ source?: string; headers?: Array<{ key?: string; value?: string }> }>;
      };
      headers = (config.headers ?? [])
        .map(
          (entry) =>
            `${entry.source ?? ""}\n${(entry.headers ?? [])
              .map((header) => `  ${header.key ?? ""}: ${header.value ?? ""}`)
              .join("\n")}`,
        )
        .join("\n");
      headersSource = ".vercel/output/config.json";
    } catch {
      headers = null;
    }
  }

  if (!headers && existsSync(headersPath)) {
    headers = await readFile(headersPath, "utf8");
  }

  if (!headers) {
    errors.push({
      path: headersSource,
      message: deploymentAdapter
        ? "Missing host security and cache headers. Run npm run build before the security gate."
        : "Missing static-host security and cache headers.",
      code: "headers_missing",
    });
  } else {
    for (const header of REQUIRED_HEADERS) {
      if (!hasHeader(headers, header)) {
        errors.push({
          path: headersSource,
          message: `Missing security header: ${header}.`,
          code: "header_missing",
        });
      }
    }

    if (!/max-age=31536000[^\n]*immutable/i.test(headers)) {
      errors.push({
        path: headersSource,
        message: "Missing immutable one-year cache for hashed assets.",
        code: "cache_hashed_assets",
      });
    }

    if (!/max-age=604800/i.test(headers)) {
      errors.push({
        path: headersSource,
        message: "Missing one-week cache for fonts.",
        code: "cache_fonts",
      });
    }

    if (!/no-cache/i.test(headers)) {
      errors.push({
        path: headersSource,
        message: "Missing no-cache policy for HTML.",
        code: "cache_html",
      });
    }

    const adminHeaders = headerBlock(headers, "/admin");
    const hasAdminRoute = htmlFiles.some((file) => isAdminRoute(file.slice(root.length + 1)));
    if (
      (sanityEnabled || hasAdminRoute) &&
      (!/cache-control:[^\n]*no-store/i.test(adminHeaders) ||
        !/x-robots-tag:[^\n]*noindex/i.test(adminHeaders))
    ) {
      errors.push({
        path: headersSource,
        message: "The editorial route must set Cache-Control: no-store and X-Robots-Tag: noindex.",
        code: "admin_headers_missing",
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

import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fg from "fast-glob";
import { normalizePageSpec } from "../../src/engine/normalizers/page-spec-v2";

export type RouteViolation = {
  file: string;
  route: string;
  message: string;
};

export type RouteCheckResult = {
  success: boolean;
  checked: string[];
  violations: RouteViolation[];
};

const PAGES_PREFIX = "src/pages/";
const SANITY_ROUTES = ["/admin", "/preview"] as const;
const NON_ROUTE_PAGES = new Set(["404"]);

function normalizedPath(value: string): string {
  return value.replaceAll("\\", "/");
}

/** Maps a `src/pages` file to the route it serves, or undefined for non-routes. */
export function routeForPageFile(file: string): string | undefined {
  const normalized = normalizedPath(file);
  if (!normalized.startsWith(PAGES_PREFIX) || !normalized.endsWith(".astro")) return undefined;

  const relative = normalized.slice(PAGES_PREFIX.length, -".astro".length);
  if (relative.includes("[")) return undefined;

  const segments = relative.split("/").filter(Boolean);
  if (segments.length === 0) return "/";
  if (NON_ROUTE_PAGES.has(segments[segments.length - 1]!)) return undefined;

  const routeSegments =
    segments[segments.length - 1] === "index" ? segments.slice(0, -1) : segments;
  return routeSegments.length === 0 ? "/" : `/${routeSegments.join("/")}`;
}

export function collectPageFiles(root: string): Promise<string[]> {
  return fg(`${PAGES_PREFIX}**/*.astro`, { cwd: root, onlyFiles: true }).then((files) =>
    files.map(normalizedPath).sort(),
  );
}

/**
 * Fails when a page file serves a route the PageSpec never accepted. This keeps
 * diagnostic pages and accidental routes out of the reviewed pull requests.
 */
export async function checkPageRoutes(options: {
  root: string;
  pageSpec: unknown;
}): Promise<RouteCheckResult> {
  const normalized = normalizePageSpec(options.pageSpec);
  if (!normalized.success) {
    throw new Error(
      `PageSpec invalid: ${normalized.errors
        .map((error) => `[${error.path}] ${error.message}`)
        .join("; ")}`,
    );
  }

  const accepted = new Set(normalized.data.acceptance.routes);
  if (normalized.data.integrations.sanity) {
    for (const route of SANITY_ROUTES) accepted.add(route);
  }

  const violations: RouteViolation[] = [];
  const checked: string[] = [];

  for (const file of await collectPageFiles(options.root)) {
    const route = routeForPageFile(file);
    if (!route) continue;
    checked.push(route);

    if (!accepted.has(route)) {
      violations.push({
        file,
        route,
        message: `"${file}" serves route "${route}", which is not listed in acceptance.routes.`,
      });
    }
  }

  return { success: violations.length === 0, checked, violations };
}

function parseRoot(args: string[]): string | undefined {
  const index = args.indexOf("--root");
  return index >= 0 ? args[index + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const root = resolve(parseRoot(args) ?? process.cwd());
  const pageSpec = JSON.parse(await readFile(join(root, "page-spec.json"), "utf8")) as unknown;
  const result = await checkPageRoutes({ root, pageSpec });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    console.warn(`✅ Routes match acceptance.routes: ${result.checked.sort().join(", ")}.`);
  } else {
    console.error("❌ Page routes outside acceptance.routes:");
    for (const violation of result.violations) {
      console.error(`  - ${violation.message}`);
    }
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

const isCli = process.argv[1] ? pathToFileURL(process.argv[1]).href === import.meta.url : false;

if (isCli) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

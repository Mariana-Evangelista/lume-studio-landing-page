import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fg from "fast-glob";
import { resolvePreviewRoot } from "../preview/preview-root.mjs";

export type LinkError = { path: string; message: string; code: string };
export type LinkResult =
  | { success: true; warnings: string[] }
  | { success: false; errors: LinkError[]; warnings: string[] };

type SpecLike = {
  project?: { baseUrl?: string };
};

function attribute(tag: string, name: string): string | undefined {
  return (
    tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1] ??
    tag.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, "i"))?.[1]
  );
}

function isPrivateRoute(file: string, root: string): boolean {
  const relative = file.slice(root.length + 1).replace(/\\/g, "/");
  return (
    /(?:^|\/)admin(?:\/index\.html|\.html)$/.test(relative) || /(^|\/)preview\//.test(relative)
  );
}

function isExternal(href: string, baseUrl: string | undefined): boolean {
  if (!/^https?:\/\//i.test(href)) return false;
  if (!baseUrl) return true;

  try {
    return new URL(href).origin !== new URL(baseUrl).origin;
  } catch {
    return true;
  }
}

function hasNewTabHint(block: string): boolean {
  return /new\s*tab|opens in a new tab|nova aba|nueva pestaña|neuer tab/i.test(block);
}

function sectionHtml(html: string, sectionId: string): string | undefined {
  const marker = `data-section="${sectionId}"`;
  const start = html.indexOf(marker);
  if (start < 0) return undefined;
  const next = html.indexOf("data-section=", start + marker.length);
  return html.slice(start, next < 0 ? html.length : next);
}

export async function checkLinks(
  options: { root?: string; sectionId?: string } = {},
): Promise<LinkResult> {
  const root = resolve(options.root ?? process.cwd());
  const dist = resolvePreviewRoot(root);
  const errors: LinkError[] = [];
  const warnings: string[] = [];

  let baseUrl: string | undefined;
  const specPath = join(root, "page-spec.json");
  if (existsSync(specPath)) {
    const spec = JSON.parse(await readFile(specPath, "utf8")) as SpecLike;
    baseUrl = spec.project?.baseUrl;
  }

  let sectionFound = !options.sectionId;

  const htmlFiles = existsSync(dist) ? await fg("**/*.html", { cwd: dist, absolute: true }) : [];

  if (htmlFiles.length === 0) {
    errors.push({
      path: "dist",
      message: "No built HTML found. Run npm run build first.",
      code: "html_missing",
    });
  }

  for (const file of htmlFiles) {
    if (isPrivateRoute(file, root)) continue;

    const html = await readFile(file, "utf8");
    const relative = file.slice(root.length + 1);
    const content = options.sectionId ? sectionHtml(html, options.sectionId) : html;
    if (!content) continue;
    if (options.sectionId) sectionFound = true;
    const anchors = content.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi);

    for (const anchor of anchors) {
      const block = anchor[0];
      const tag = block.match(/^<a\b[^>]*>/i)?.[0] ?? block;
      const href = attribute(tag, "href");
      if (!href || !isExternal(href, baseUrl)) continue;

      if (attribute(tag, "target") !== "_blank") {
        errors.push({
          path: relative,
          message: `External link "${href}" must open in a new tab.`,
          code: "external_link_target",
        });
      }

      const rel = (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/);
      if (!rel.includes("noopener") || !rel.includes("noreferrer")) {
        errors.push({
          path: relative,
          message: `External link "${href}" must set rel="noopener noreferrer".`,
          code: "external_link_rel",
        });
      }

      if (!hasNewTabHint(block)) {
        errors.push({
          path: relative,
          message: `External link "${href}" needs an accessible new-tab hint.`,
          code: "external_link_hint",
        });
      }
    }
  }

  if (!sectionFound) {
    errors.push({
      path: "dist/**/*.html",
      message: `The built HTML has no section "${options.sectionId}".`,
      code: "section_missing",
    });
  }

  if (errors.length > 0) return { success: false, errors, warnings };
  return { success: true, warnings };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const root = rootIndex >= 0 ? args[rootIndex + 1] : process.cwd();
  const sectionIndex = args.indexOf("--section");
  const sectionId = sectionIndex >= 0 ? args[sectionIndex + 1] : undefined;
  const result = await checkLinks({ root, sectionId });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    console.warn("External link behavior checks passed.");
  } else {
    for (const error of result.errors) {
      console.error(`[${error.code}] ${error.path}: ${error.message}`);
    }
  }

  if (!result.success) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}

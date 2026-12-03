import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const VERCEL_OUTPUT = ".vercel/output/static";
const PREVIEW_ROOT_CANDIDATES = [VERCEL_OUTPUT, "dist/client", "dist"];
const ADAPTER_CONFIG_FILES = ["astro.config.mjs", "astro.config.ts", "astro.config.js"];

/**
 * A leftover Vercel output from another branch must not hijack the preview:
 * only consider it when the project actually registers the Vercel adapter.
 */
function usesVercelAdapter(root) {
  for (const file of ADAPTER_CONFIG_FILES) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    if (/@astrojs\/vercel/.test(readFileSync(path, "utf8"))) return true;
  }

  return false;
}

/**
 * Resolves the directory that holds the built site. A hybrid build with an
 * adapter emits prerendered pages under `dist/client`, while a fully static
 * build emits them under `dist`.
 *
 * @param {string} root
 * @returns {string}
 */
export function resolvePreviewRoot(root) {
  const candidates = usesVercelAdapter(root)
    ? PREVIEW_ROOT_CANDIDATES
    : PREVIEW_ROOT_CANDIDATES.filter((relative) => relative !== VERCEL_OUTPUT);

  for (const relative of candidates) {
    const candidate = join(root, relative);
    if (existsSync(candidate) && statSync(candidate).isDirectory()) {
      return candidate;
    }
  }

  return join(root, "dist");
}

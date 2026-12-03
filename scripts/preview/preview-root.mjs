import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const VERCEL_OUTPUT = ".vercel/output/static";
const ADAPTER_CONFIG_FILES = ["astro.config.mjs", "astro.config.ts", "astro.config.js"];
const ADAPTER_PATTERN = /adapter\s*:|@astrojs\/(node|vercel|netlify|cloudflare)/;

function adapterSource(root) {
  for (const file of ADAPTER_CONFIG_FILES) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    return readFileSync(path, "utf8");
  }

  return "";
}

function previewCandidates(root) {
  const source = adapterSource(root);
  const usesAdapter = ADAPTER_PATTERN.test(source);
  const usesVercel = /@astrojs\/vercel/.test(source);

  return [...(usesVercel ? [VERCEL_OUTPUT] : []), ...(usesAdapter ? ["dist/client"] : []), "dist"];
}

/**
 * Resolves the directory that holds the built site. A hybrid build with an
 * adapter emits prerendered pages under `dist/client`, while a fully static
 * build emits them under `dist`. Leftover adapter output from another branch is
 * ignored when the current project registers no adapter.
 *
 * @param {string} root
 * @returns {string}
 */
export function resolvePreviewRoot(root) {
  for (const relative of previewCandidates(root)) {
    const candidate = join(root, relative);
    if (existsSync(candidate) && statSync(candidate).isDirectory()) {
      return candidate;
    }
  }

  return join(root, "dist");
}

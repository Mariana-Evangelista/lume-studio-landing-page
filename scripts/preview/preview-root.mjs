import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

const PREVIEW_ROOT_CANDIDATES = [".vercel/output/static", "dist/client", "dist"];

/**
 * Resolves the directory that holds the built site. A hybrid build with an
 * adapter emits prerendered pages under `dist/client`, while a fully static
 * build emits them under `dist`.
 *
 * @param {string} root
 * @returns {string}
 */
export function resolvePreviewRoot(root) {
  for (const relative of PREVIEW_ROOT_CANDIDATES) {
    const candidate = join(root, relative);
    if (existsSync(candidate) && statSync(candidate).isDirectory()) {
      return candidate;
    }
  }

  return join(root, "dist");
}

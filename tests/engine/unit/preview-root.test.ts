import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolvePreviewRoot } from "../../../scripts/preview/preview-root.mjs";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "preview-root-"));
  roots.push(root);
  return root;
}

describe("resolvePreviewRoot", () => {
  it("ignores a leftover Vercel output when the project has no Vercel adapter", async () => {
    const root = await createRoot();
    await writeFile(join(root, "astro.config.mjs"), "export default {};\n");
    await mkdir(join(root, ".vercel", "output", "static"), { recursive: true });
    await mkdir(join(root, "dist"), { recursive: true });
    await writeFile(join(root, "dist", "index.html"), "<html></html>\n");

    expect(resolvePreviewRoot(root)).toBe(join(root, "dist"));
  });

  it("uses the Vercel output when the project registers the Vercel adapter", async () => {
    const root = await createRoot();
    await writeFile(join(root, "astro.config.mjs"), "import vercel from '@astrojs/vercel';\n");
    await mkdir(join(root, ".vercel", "output", "static"), { recursive: true });
    await mkdir(join(root, "dist"), { recursive: true });
    await writeFile(join(root, "dist", "index.html"), "<html></html>\n");

    expect(resolvePreviewRoot(root)).toBe(join(root, ".vercel", "output", "static"));
  });

  it("prefers the hybrid client output when the project registers an adapter", async () => {
    const root = await createRoot();
    await writeFile(join(root, "astro.config.ts"), "import node from '@astrojs/node';\n");
    await mkdir(join(root, "dist", "client"), { recursive: true });
    await mkdir(join(root, "dist"), { recursive: true });

    expect(resolvePreviewRoot(root)).toBe(join(root, "dist", "client"));
  });

  it("ignores a leftover hybrid client output without an adapter", async () => {
    const root = await createRoot();
    await writeFile(join(root, "astro.config.ts"), "export default {};\n");
    await mkdir(join(root, "dist", "client"), { recursive: true });
    await mkdir(join(root, "dist"), { recursive: true });

    expect(resolvePreviewRoot(root)).toBe(join(root, "dist"));
  });

  it("falls back to dist when nothing is built", async () => {
    const root = await createRoot();
    await writeFile(join(root, "astro.config.mjs"), "export default {};\n");

    expect(resolvePreviewRoot(root)).toBe(join(root, "dist"));
  });
});

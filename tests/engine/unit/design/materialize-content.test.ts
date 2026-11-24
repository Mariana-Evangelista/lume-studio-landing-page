import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { materializeContent } from "../../../../scripts/design/materialize-content";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };
import multi from "../../fixtures/page-spec-v2/valid-multilocale.json" with { type: "json" };

const PROTOTYPE = join(__dirname, "../../fixtures/prototype");

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

describe("materializeContent", () => {
  it("writes single-locale static data, config and theme", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-single-"));
    try {
      const result = await materializeContent({ root, spec: single, prototypeRoot: PROTOTYPE });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.files).toEqual(
        expect.arrayContaining([
          "src/static-data/site-content.ts",
          "src/static-data/pages.ts",
          "src/config/site.ts",
          "src/styles/theme.css",
        ]),
      );
      expect(result.files).not.toContain("src/i18n/routing.ts");

      const content = await readFile(join(root, "src/static-data/site-content.ts"), "utf8");
      expect(content).toContain('from "./types"');

      const site = await readFile(join(root, "src/config/site.ts"), "utf8");
      expect(site).toContain('"ACME SaaS"');
      expect(site).toContain('"defaultLocale": "en"');

      const theme = await readFile(join(root, "src/styles/theme.css"), "utf8");
      expect(theme).toContain("--color-accent: #2563eb;");

      const globalCss = await readFile(join(root, "src/styles/global.css"), "utf8");
      expect(globalCss).toContain('@import "./theme.css";');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("writes per-locale content and i18n modules for multi-locale specs", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-multi-"));
    try {
      const result = await materializeContent({ root, spec: multi, prototypeRoot: PROTOTYPE });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.files).toEqual(
        expect.arrayContaining([
          "src/static-data/en/site-content.ts",
          "src/static-data/pt-br/site-content.ts",
          "src/i18n/routing.ts",
          "src/i18n/locale.ts",
          "src/i18n/content.ts",
        ]),
      );

      const localeContent = await readFile(join(root, "src/static-data/en/site-content.ts"), "utf8");
      expect(localeContent).toContain('from "../types"');

      const i18nContent = await readFile(join(root, "src/i18n/content.ts"), "utf8");
      expect(i18nContent).toContain("getContent");
      expect(i18nContent).toContain('"pt-br"');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not write files in dry-run mode", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-dry-"));
    try {
      const result = await materializeContent({
        root,
        spec: single,
        prototypeRoot: PROTOTYPE,
        dryRun: true,
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.files).toContain("src/static-data/site-content.ts");
      expect(await exists(join(root, "src/static-data/site-content.ts"))).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("refuses to overwrite files without force", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-force-"));
    try {
      await mkdir(join(root, "src/static-data"), { recursive: true });
      await writeFile(join(root, "src/static-data/site-content.ts"), "sentinel");

      const blocked = await materializeContent({ root, spec: single, prototypeRoot: PROTOTYPE });
      expect(blocked.success).toBe(false);
      if (blocked.success) return;
      expect(blocked.errors.some((error) => error.code === "file_exists")).toBe(true);

      const forced = await materializeContent({
        root,
        spec: single,
        prototypeRoot: PROTOTYPE,
        force: true,
      });
      expect(forced.success).toBe(true);
      expect(await readFile(join(root, "src/static-data/site-content.ts"), "utf8")).not.toBe("sentinel");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

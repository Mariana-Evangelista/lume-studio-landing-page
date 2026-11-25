import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { materializeContent } from "../../../../scripts/design/materialize-content";
import multipage from "../../fixtures/page-spec-v2/valid-multipage-multilocale.json" with { type: "json" };
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };
import multi from "../../fixtures/page-spec-v2/valid-multilocale.json" with { type: "json" };

const PROTOTYPE = join(__dirname, "../../fixtures/prototype");
const MULTIPAGE_PROTOTYPE = join(__dirname, "../../fixtures/prototype-multipage");

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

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

  it("writes per-locale content and localized pages from a per-locale copy file", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-multipage-"));
    try {
      const result = await materializeContent({
        root,
        spec: multipage,
        prototypeRoot: MULTIPAGE_PROTOTYPE,
      });

      expect(result.success).toBe(true);
      if (!result.success) return;

      const en = await readFile(join(root, "src/static-data/en/site-content.ts"), "utf8");
      const ptBr = await readFile(
        join(root, "src/static-data/pt-br/site-content.ts"),
        "utf8",
      );
      const defaultContent = await readFile(
        join(root, "src/static-data/site-content.ts"),
        "utf8",
      );
      const pages = await readFile(join(root, "src/static-data/pages.ts"), "utf8");

      expect(en).toContain("Build faster with ACME");
      expect(ptBr).toContain("Construa mais rapido com a ACME");
      expect(defaultContent).toContain("Build faster with ACME");
      expect(defaultContent).not.toContain("Construa mais rapido");
      expect(pages).toContain('"path": "/about/"');
      expect(pages).toContain('"locale": "en"');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails with copy_locale_missing when a locale object is absent", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-missing-locale-"));
    const prototypeRoot = join(root, "prototype");
    try {
      await cp(MULTIPAGE_PROTOTYPE, prototypeRoot, { recursive: true });
      const copy = clone(
        JSON.parse(await readFile(join(prototypeRoot, "copy.json"), "utf8")) as Record<
          string,
          unknown
        >,
      );
      delete copy["pt-br"];
      await writeFile(join(prototypeRoot, "copy.json"), JSON.stringify(copy));

      const result = await materializeContent({ root, spec: multipage, prototypeRoot });

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "copy_locale_missing")).toBe(true);
      expect(result.errors).toContainEqual(
        expect.objectContaining({ path: "copy.json.pt-br" }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to shared copy for multi-locale projects without locale keys", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-shared-"));
    try {
      const result = await materializeContent({ root, spec: multi, prototypeRoot: PROTOTYPE });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(
        result.warnings.some((warning) => warning.includes("no per-locale keys")),
      ).toBe(true);

      const en = await readFile(join(root, "src/static-data/en/site-content.ts"), "utf8");
      const ptBr = await readFile(
        join(root, "src/static-data/pt-br/site-content.ts"),
        "utf8",
      );
      expect(en).toContain("Build faster with ACME");
      expect(ptBr).toContain("Build faster with ACME");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("maps locale-prefixed pages to their locale", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-localized-page-"));
    try {
      const spec = clone(multipage) as unknown as {
        content: { pages: Array<Record<string, unknown>> };
      };
      spec.content.pages.push({
        id: "about-pt",
        path: "/pt-br/about/",
        name: "Sobre",
        type: "content",
        source: "about.html",
        sections: [{ id: "about", type: "about", order: 0, copyKey: "about" }],
      });

      const result = await materializeContent({
        root,
        spec,
        prototypeRoot: MULTIPAGE_PROTOTYPE,
      });

      expect(result.success).toBe(true);
      const pages = await readFile(join(root, "src/static-data/pages.ts"), "utf8");
      expect(pages).toContain('"path": "/pt-br/about/"');
      expect(pages).toContain('"locale": "pt-br"');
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

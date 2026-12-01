import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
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
        ]),
      );
      expect(result.files).not.toContain("src/i18n/routing.ts");

      const content = await readFile(join(root, "src/static-data/site-content.ts"), "utf8");
      expect(content).toContain('from "./types"');

      const site = await readFile(join(root, "src/config/site.ts"), "utf8");
      expect(site).toContain('"ACME SaaS"');
      expect(site).toContain('"defaultLocale": "en"');

      const globalCss = await readFile(join(root, "src/styles/global.css"), "utf8");
      expect(globalCss).toContain("@theme");
      expect(globalCss).toContain("--color-accent: #2563eb;");
      expect(globalCss).not.toContain('@import "./theme.css";');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves authored keyframes and motion rules while regenerating theme tokens", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-motion-"));
    try {
      await mkdir(join(root, "src/styles"), { recursive: true });
      await writeFile(
        join(root, "src/styles/global.css"),
        [
          '@import "tailwindcss";',
          "@theme {",
          "  --color-outdated: #000000;",
          "}",
          "@keyframes hero-in {",
          "  from { opacity: 0; }",
          "  to { opacity: 1; }",
          "}",
          'html.motion [data-reveal] { opacity: 0; }',
          '[data-reveal].is-in { opacity: 1; }',
        ].join("\n"),
      );

      const result = await materializeContent({ root, spec: single, prototypeRoot: PROTOTYPE });

      expect(result.success).toBe(true);
      const globalCss = await readFile(join(root, "src/styles/global.css"), "utf8");
      expect(globalCss).toContain("@keyframes hero-in");
      expect(globalCss).toContain("html.motion [data-reveal]");
      expect(globalCss).toContain("[data-reveal].is-in");
      expect(globalCss).not.toContain("--color-outdated");
      expect(globalCss.match(/@theme\s*\{/g)).toHaveLength(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes pixel design tokens to rem and keeps one global theme source", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-tokens-"));
    const prototypeRoot = join(root, "prototype");
    try {
      await cp(PROTOTYPE, prototypeRoot, { recursive: true });
      await writeFile(
        join(prototypeRoot, "design-report.json"),
        JSON.stringify({
          effectiveTokens: {
            "color.accent": "#2563eb",
            "spacing.gutter": "24px",
            "radius.card": "8px",
            "font.size-body": "16px",
            "border.hairline": "1px",
          },
        }),
      );

      const result = await materializeContent({ root, spec: single, prototypeRoot });
      expect(result.success).toBe(true);
      if (!result.success) return;

      const globalCss = await readFile(join(root, "src/styles/global.css"), "utf8");
      expect(globalCss).toContain("--spacing-gutter: 1.5rem;");
      expect(globalCss).toContain("--radius-card: 0.5rem;");
      expect(globalCss).toContain("--font-size-body: 1rem;");
      expect(globalCss).toContain("--border-hairline: 0.0625rem;");
      expect(globalCss).not.toMatch(/\dpx\b/);
      expect(globalCss.match(/@theme\s*\{/g)).toHaveLength(1);
      expect(globalCss).not.toContain('@import "./theme.css";');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reads nested effective token groups from the design report", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-nested-tokens-"));
    const prototypeRoot = join(root, "prototype");
    try {
      await cp(PROTOTYPE, prototypeRoot, { recursive: true });
      await writeFile(
        join(prototypeRoot, "design-report.json"),
        JSON.stringify({
          effectiveTokens: {
            source: "output/artefacts",
            colors: { primary: "#8c5b3e", surface: "#f5f1ea" },
            typography: {
              display: { raw: '"Cormorant Garamond", serif' },
            },
            variables: { "--container": "1368px" },
          },
        }),
      );

      const result = await materializeContent({ root, spec: single, prototypeRoot });
      expect(result.success).toBe(true);
      if (!result.success) return;

      const globalCss = await readFile(join(root, "src/styles/global.css"), "utf8");
      expect(globalCss).toContain("--color-primary: #8c5b3e;");
      expect(globalCss).toContain('--font-display: "Cormorant Garamond", serif;');
      expect(globalCss).toContain("--container: 85.5rem;");
      expect(globalCss).not.toContain("--source");

      const site = await readFile(join(root, "src/config/site.ts"), "utf8");
      expect(site).toContain('"themeColor": "#8c5b3e"');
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

      const localeContent = await readFile(
        join(root, "src/static-data/en/site-content.ts"),
        "utf8",
      );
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
      const ptBr = await readFile(join(root, "src/static-data/pt-br/site-content.ts"), "utf8");
      const defaultContent = await readFile(join(root, "src/static-data/site-content.ts"), "utf8");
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
      expect(result.errors).toContainEqual(expect.objectContaining({ path: "copy.json.pt-br" }));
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
      expect(result.warnings.some((warning) => warning.includes("no per-locale keys"))).toBe(true);

      const en = await readFile(join(root, "src/static-data/en/site-content.ts"), "utf8");
      const ptBr = await readFile(join(root, "src/static-data/pt-br/site-content.ts"), "utf8");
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

  it("writes PageSpec notFound copy into site content when the template has a 404 page", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-not-found-"));
    try {
      await mkdir(join(root, "src/pages"), { recursive: true });
      await writeFile(join(root, "src/pages/404.astro"), "");
      const spec = clone(single) as unknown as {
        notFound?: { copy: Record<string, Record<string, string>> };
      };
      spec.notFound = {
        copy: { en: { title: "Lost page", description: "Gone", backHome: "Home" } },
      };

      const result = await materializeContent({ root, spec, prototypeRoot: PROTOTYPE });
      expect(result.success).toBe(true);
      if (!result.success) return;

      const content = await readFile(join(root, "src/static-data/site-content.ts"), "utf8");
      expect(content).toContain('"notFound"');
      expect(content).toContain('"Lost page"');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to template default 404 copy when PageSpec has none", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-not-found-default-"));
    try {
      await mkdir(join(root, "src/pages"), { recursive: true });
      await writeFile(join(root, "src/pages/404.astro"), "");

      const result = await materializeContent({ root, spec: single, prototypeRoot: PROTOTYPE });
      expect(result.success).toBe(true);
      if (!result.success) return;

      const content = await readFile(join(root, "src/static-data/site-content.ts"), "utf8");
      expect(content).toContain('"Page not found"');
      expect(content).toContain('"Back to home"');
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

  it("asks before overwriting existing files", async () => {
    const root = await mkdtemp(join(tmpdir(), "materialize-confirm-"));
    try {
      await mkdir(join(root, "src/static-data"), { recursive: true });
      await writeFile(join(root, "src/static-data/site-content.ts"), "sentinel");

      const blocked = await materializeContent({ root, spec: single, prototypeRoot: PROTOTYPE });
      expect(blocked.success).toBe(false);
      if (blocked.success) return;
      expect(blocked.errors.some((error) => error.code === "file_exists")).toBe(true);

      const declined = vi.fn(async () => false);
      const refused = await materializeContent({
        root,
        spec: single,
        prototypeRoot: PROTOTYPE,
        confirmOverwrite: declined,
      });
      expect(refused.success).toBe(false);
      expect(declined).toHaveBeenCalledWith(
        expect.arrayContaining(["src/static-data/site-content.ts"]),
      );
      expect(await readFile(join(root, "src/static-data/site-content.ts"), "utf8")).toBe(
        "sentinel",
      );

      const accepted = vi.fn(async () => true);
      const overwritten = await materializeContent({
        root,
        spec: single,
        prototypeRoot: PROTOTYPE,
        confirmOverwrite: accepted,
      });
      expect(overwritten.success).toBe(true);
      expect(accepted).toHaveBeenCalledWith(
        expect.arrayContaining(["src/static-data/site-content.ts"]),
      );
      expect(await readFile(join(root, "src/static-data/site-content.ts"), "utf8")).not.toBe(
        "sentinel",
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

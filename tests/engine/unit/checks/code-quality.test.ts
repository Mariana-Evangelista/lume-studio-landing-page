import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanCodeQuality } from "../../../../src/engine/checks/code-quality";

const roots: string[] = [];
const CLEAN_PROTOTYPE = join(
  process.cwd(),
  "tests",
  "engine",
  "fixtures",
  "prototype",
);
const DIRTY_PROTOTYPE = join(
  process.cwd(),
  "tests",
  "engine",
  "fixtures",
  "prototype-dirty",
);

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true, maxRetries: 3 })),
  );
});

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "code-quality-"));
  roots.push(root);

  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }

  return root;
}

function rules(violations: Array<{ rule: string }>): string[] {
  return violations.map((violation) => violation.rule);
}

describe("scanCodeQuality", () => {
  it("passes for the clean prototype package", async () => {
    const root = join(process.cwd(), "tests", "engine", "fixtures", "prototype");
    const result = await scanCodeQuality({
      root,
      files: [
        join(CLEAN_PROTOTYPE, "index.html"),
        join(CLEAN_PROTOTYPE, "styles.css"),
        join(CLEAN_PROTOTYPE, "app.js"),
      ],
    });

    expect(result.success).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it("fails for the dirty prototype package", async () => {
    const root = join(process.cwd(), "tests", "engine", "fixtures", "prototype-dirty");
    const result = await scanCodeQuality({
      root,
      files: [
        join(DIRTY_PROTOTYPE, "index.html"),
        join(DIRTY_PROTOTYPE, "styles.css"),
        join(DIRTY_PROTOTYPE, "app.js"),
      ],
    });
    const found = rules(result.violations);

    expect(result.success).toBe(false);
    expect(found).toEqual(
      expect.arrayContaining([
        "no-comment",
        "no-inline-event-handler",
        "no-inline-script",
        "no-inline-style",
        "no-px-unit",
        "no-style-tag",
        "portuguese-identifier",
        "prefer-astro-image",
      ]),
    );
    expect(found).toContain("no-arbitrary-px");
    expect(found).toContain("no-arbitrary-value");
  });

  it("fails for dirty product code and reports file locations", async () => {
    const root = await fixture({
      "src/components/Dirty.astro": `---
const titulo = "Hello";
---
<section style="padding: 24px">
  <!-- copied prototype comment -->
  <script>console.log("inline");</script>
  <div set:html={titulo} class="p-[16px]"></div>
</section>
`,
    });

    const result = await scanCodeQuality({ root });
    const found = rules(result.violations);

    expect(result.success).toBe(false);
    expect(found).toEqual(
      expect.arrayContaining([
        "no-comment",
        "no-inline-script",
        "no-inline-style",
        "no-px-unit",
        "no-arbitrary-px",
        "no-arbitrary-value",
        "no-set-html",
        "portuguese-identifier",
      ]),
    );
    expect(result.violations.every((violation) => violation.line > 0)).toBe(true);
  });

  it("does not flag URLs or string contents as comments", async () => {
    const root = await fixture({
      "src/components/Probe.ts": `export const url = "https://example.com/a/*not-a-comment*/c";
export const anchor = "https://example.com/#section";
export const label = "texto";
`,
    });

    const result = await scanCodeQuality({ root });

    expect(result.success).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it("rejects arbitrary values that duplicate a theme token", async () => {
    const root = await fixture({
      "src/styles/global.css":
        '@import "tailwindcss";\n@theme {\n  --color-brand-primary: #2563eb;\n}\n',
      "src/components/Hero.astro":
        '<section class="bg-[#2563eb] text-[1rem] p-[1.5rem]"></section>\n',
    });

    const result = await scanCodeQuality({ root });

    expect(result.success).toBe(false);
    expect(rules(result.violations)).toContain("no-arbitrary-value");
  });

  it("allows only src/styles/global.css under src", async () => {
    const root = await fixture({
      "src/styles/global.css":
        '@import "tailwindcss";\n@theme {\n  --color-brand-primary: #2563eb;\n}\n',
      "src/styles/extra.css": ".hero { padding: 2rem; }\n",
    });

    const result = await scanCodeQuality({ root });

    expect(result.success).toBe(false);
    expect(rules(result.violations)).toContain("no-extra-css");
  });

  it("allows JSON-LD data scripts while rejecting generic set:html", async () => {
    const root = await fixture({
      "src/components/JsonLd.astro": `---
const payload = { name: "ACME" };
---
<script type="application/ld+json" set:html={JSON.stringify(payload)} />
`,
      "src/components/RawHtml.astro": `<div set:html={"unsafe"}></div>\n`,
    });

    const result = await scanCodeQuality({ root });
    const files = result.violations.map((violation) => violation.file);

    expect(files).toContain("src/components/RawHtml.astro");
    expect(files).not.toContain("src/components/JsonLd.astro");
  });

  it("suggests canonical utilities for arbitrary class values and variants", async () => {
    const root = await fixture({
      "src/components/Hero.astro": `<section class="w-[32rem] max-w-[32rem] min-w-[24rem] p-[2rem] m-[0.5rem] gap-[0.75rem] text-[0.875rem] text-[1rem] rounded-[0.5rem] md:w-[36rem] hover:p-[2rem] dark:text-[1rem] -mt-[2rem]"></section>\n`,
    });

    const result = await scanCodeQuality({ root });
    const messages = result.violations.map((violation) => violation.message).join("\n");

    expect(result.success).toBe(false);
    expect(result.warnings).toEqual([]);
    for (const suggestion of [
      "w-lg",
      "max-w-lg",
      "min-w-sm",
      "p-8",
      "m-2",
      "gap-3",
      "text-sm",
      "text-base",
      "rounded-lg",
      "md:w-xl",
      "hover:p-8",
      "dark:text-base",
      "-mt-8",
    ]) {
      expect(messages).toContain(`"${suggestion}"`);
    }
  });

  it("resolves classes inside cn, clsx, className and class:list", async () => {
    const root = await fixture({
      "src/components/Button.tsx": `export const Button = () => <button className="w-[32rem]" />;
export const styles = cn("m-[0.5rem]", active && "gap-[0.75rem]");
export const other = clsx({ "text-[1rem]": active });
`,
      "src/components/List.astro": `<ul class:list={["p-[2rem]", active && "rounded-[0.5rem]"]}></ul>\n`,
    });

    const result = await scanCodeQuality({ root });
    const messages = result.violations.map((violation) => violation.message).join("\n");

    expect(result.success).toBe(false);
    for (const suggestion of ["w-lg", "m-2", "gap-3", "text-base", "p-8", "rounded-lg"]) {
      expect(messages).toContain(`"${suggestion}"`);
    }
  });

  it("prefers custom @theme tokens over default scales", async () => {
    const root = await fixture({
      "src/styles/global.css":
        '@import "tailwindcss";\n@theme {\n  --container-huge: 32rem;\n  --radius-brand: 0.5rem;\n  --text-brand: 0.875rem;\n}\n',
      "src/components/Hero.astro":
        '<section class="w-[32rem] rounded-[0.5rem] text-[0.875rem]"></section>\n',
    });

    const result = await scanCodeQuality({ root });
    const messages = result.violations.map((violation) => violation.message).join("\n");

    expect(messages).toContain('"w-huge"');
    expect(messages).toContain('"rounded-brand"');
    expect(messages).toContain('"text-brand"');
  });

  it("drops a default scale value when @theme overrides that token", async () => {
    const root = await fixture({
      "src/styles/global.css": '@import "tailwindcss";\n@theme {\n  --container-lg: 30rem;\n}\n',
      "src/components/Hero.astro": '<section class="w-[32rem]"></section>\n',
    });

    const result = await scanCodeQuality({ root });

    expect(result.success).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.warnings.map((warning) => warning.message).join("\n")).not.toContain('"w-lg"');
  });

  it("allows arbitrary values without a canonical utility and reports a warning", async () => {
    const root = await fixture({
      "src/components/Hero.astro": '<section class="w-[33.5rem] max-w-[50%]"></section>\n',
    });

    const result = await scanCodeQuality({ root });

    expect(result.success).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.warnings.map((warning) => warning.rule)).toContain("non-canonical-arbitrary");
    expect(result.warnings.some((warning) => warning.message.includes('"w-[33.5rem]"'))).toBe(true);
    expect(result.warnings.some((warning) => warning.message.includes('"max-w-[50%]"'))).toBe(
      false,
    );
  });

  it("does not treat URLs or plain strings as class values", async () => {
    const root = await fixture({
      "src/components/Probe.ts": `export const url = "https://example.com/w-[32rem]";
export const label = "p-[2rem]";
export const query = "https://example.com/a/*not-a-comment*/c";
`,
    });

    const result = await scanCodeQuality({ root });

    expect(result.success).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  describe("canonical Tailwind fallback rules", () => {
    it("reports an error with a copy-pasteable suggestion when a canonical utility exists", async () => {
      const root = await fixture({
        "src/components/Hero.astro": '<section class="w-[32rem]"></section>\n',
      });

      const result = await scanCodeQuality({ root });

      expect(result.success).toBe(false);
      expect(result.warnings).toEqual([]);
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0]?.rule).toBe("no-arbitrary-value");
      expect(result.violations[0]?.message).toBe(
        'Arbitrary value "w-[32rem]" duplicates the canonical utility "w-lg". Use "w-lg" instead.',
      );
    });

    it("allows a relative arbitrary value without a canonical utility with a warning", async () => {
      const root = await fixture({
        "src/components/Hero.astro": '<section class="w-[31rem]"></section>\n',
      });

      const result = await scanCodeQuality({ root });

      expect(result.success).toBe(true);
      expect(result.violations).toEqual([]);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]?.rule).toBe("non-canonical-arbitrary");
      expect(result.warnings[0]?.message).toContain('"w-[31rem]"');
    });

    it("keeps variants and negative prefixes on the suggested utility", async () => {
      const root = await fixture({
        "src/components/Hero.astro": '<section class="md:w-[32rem] -mt-[2rem]"></section>\n',
      });

      const result = await scanCodeQuality({ root });
      const messages = result.violations.map((violation) => violation.message).join("\n");

      expect(result.success).toBe(false);
      expect(result.warnings).toEqual([]);
      expect(messages).toContain('"md:w-lg"');
      expect(messages).toContain('"-mt-8"');
      expect(messages).not.toContain('"w-lg"');
      expect(messages).not.toContain('"mt-8"');
    });

    it("always reports arbitrary px values as errors", async () => {
      const root = await fixture({
        "src/components/Hero.astro": '<section class="w-[500px] w-[512px]"></section>\n',
      });

      const result = await scanCodeQuality({ root });
      const messages = result.violations.map((violation) => violation.message);

      expect(result.success).toBe(false);
      expect(rules(result.violations).filter((rule) => rule === "no-arbitrary-px")).toHaveLength(2);
      expect(messages).toContain(
        'Arbitrary Tailwind value "[500px]" uses px; use a canonical utility or a relative unit.',
      );
      expect(messages).toContain(
        'Arbitrary Tailwind value "[512px]" uses px; use a canonical utility or a relative unit.',
      );
      expect(messages).toContain(
        'Arbitrary value "w-[512px]" duplicates the canonical utility "w-lg". Use "w-lg" instead.',
      );
    });

    it("gives custom @theme tokens priority over the default scale", async () => {
      const root = await fixture({
        "src/styles/global.css":
          '@import "tailwindcss";\n@theme {\n  --container-wide: 32rem;\n}\n',
        "src/components/Hero.astro": '<section class="w-[32rem]"></section>\n',
      });

      const result = await scanCodeQuality({ root });
      const messages = result.violations.map((violation) => violation.message).join("\n");

      expect(result.success).toBe(false);
      expect(messages).toContain('"w-wide"');
      expect(messages).not.toContain('"w-lg"');
    });

    it("excludes copy files while still scanning other static-data modules", async () => {
      const root = await fixture({
        "src/static-data/site-content.ts":
          'export const siteContent = { hero: { headline: "Entrega em 24px", className: "w-[32rem]" } };\n',
        "src/static-data/pt-br/site-content.ts":
          'export const siteContent = { hero: { headline: "Conteudo em 2px", className: "p-[2rem]" } };\n',
        "src/static-data/types.ts":
          'export type Copy = { width: string };\nexport const width = "24px";\n',
        "src/static-data/pages.ts":
          'export const margin = "2px";\nexport const pages = [{ path: "/" }];\n',
      });

      const result = await scanCodeQuality({ root });
      const files = result.violations.map((violation) => violation.file);

      expect(result.excluded).toEqual([
        "src/static-data/pt-br/site-content.ts",
        "src/static-data/site-content.ts",
      ]);
      expect(result.scanned).toEqual(["src/static-data/pages.ts", "src/static-data/types.ts"]);
      expect(result.warnings).toEqual([]);
      expect(rules(result.violations).filter((rule) => rule === "no-px-unit")).toHaveLength(2);
      expect(files).toContain("src/static-data/types.ts");
      expect(files).toContain("src/static-data/pages.ts");
      expect(files).not.toContain("src/static-data/site-content.ts");
      expect(files).not.toContain("src/static-data/pt-br/site-content.ts");
    });
  });

  describe("component structure", () => {
    it("accepts index.astro, components and scripts inside a section", async () => {
      const root = await fixture({
        "src/components/sections/hero/index.astro": "<section></section>\n",
        "src/components/sections/hero/components/Heading.astro": "<h1>Hello</h1>\n",
        "src/components/sections/hero/scripts/hero-content.ts":
          "export const heroContent = { label: 'Hello' };\n",
        "src/components/ui/CtaLink.astro": '<a href="/">Home</a>\n',
        "src/components/sections/SectionPlaceholder.astro": "<section></section>\n",
      });

      const result = await scanCodeQuality({ root });

      expect(result.success).toBe(true);
      expect(result.violations).toEqual([]);
    });

    it("rejects misplaced section files and media", async () => {
      const root = await fixture({
        "src/components/sections/hero/index.astro": "<section></section>\n",
        "src/components/sections/hero/Sub.astro": "<div></div>\n",
        "src/components/sections/hero/content.ts": "export const content = {};\n",
        "src/components/sections/hero/components/Helper.ts": "export const helper = {};\n",
        "src/components/sections/hero/poster.jpg": "binary",
        "src/components/sections/hero/navigation-styles.ts": "export const nav = '';\n",
        "src/components/ui/hero.png": "binary",
      });

      const result = await scanCodeQuality({ root });
      const found = rules(result.violations);

      expect(result.success).toBe(false);
      expect(found).toEqual(
        expect.arrayContaining([
          "section-structure",
          "section-script-location",
          "component-asset-location",
          "no-style-module",
        ]),
      );
    });

    it("runs the structural check even when files is provided", async () => {
      const root = await fixture({
        "src/components/sections/hero/poster.jpg": "binary",
      });

      const result = await scanCodeQuality({ root, files: [] });

      expect(result.success).toBe(false);
      expect(rules(result.violations)).toContain("component-asset-location");
    });
  });

  describe("section imports", () => {
    it("allows imports from the same section, ui and assets", async () => {
      const root = await fixture({
        "src/components/sections/hero/index.astro": [
          "---",
          'import Heading from "./components/Heading.astro";',
          'import CtaLink from "../../ui/CtaLink.astro";',
          'import poster from "../../../assets/hero/poster.jpg";',
          "---",
          "<section><Heading /><CtaLink href=\"/\" label=\"Home\" /></section>",
          "",
        ].join("\n"),
        "src/components/sections/hero/components/Heading.astro": "<h1>Hello</h1>\n",
        "src/components/ui/CtaLink.astro": '<a href="/">Home</a>\n',
        "src/assets/hero/poster.jpg": "binary",
      });

      const result = await scanCodeQuality({ root });

      expect(result.success).toBe(true);
    });

    it("rejects imports from another section", async () => {
      const root = await fixture({
        "src/components/sections/hero/index.astro": [
          "---",
          'import Card from "../features/components/Card.astro";',
          "---",
          "<section><Card /></section>",
          "",
        ].join("\n"),
        "src/components/sections/features/components/Card.astro": "<article></article>\n",
      });

      const result = await scanCodeQuality({ root, files: [] });

      expect(result.success).toBe(false);
      expect(rules(result.violations)).toContain("section-boundary");
    });
  });
});

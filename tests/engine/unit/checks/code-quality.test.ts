import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanCodeQuality } from "../../../../src/engine/checks/code-quality";

const roots: string[] = [];
const CLEAN_ARTEFACTS = join(
  process.cwd(),
  "tests",
  "engine",
  "fixtures",
  "prototype",
  "artefacts",
);
const DIRTY_ARTEFACTS = join(
  process.cwd(),
  "tests",
  "engine",
  "fixtures",
  "prototype-dirty",
  "artefacts",
);

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) =>
      rm(root, { recursive: true, force: true, maxRetries: 3 }),
    ),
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
  it("passes for the clean prototype artefacts", async () => {
    const root = join(process.cwd(), "tests", "engine", "fixtures", "prototype");
    const result = await scanCodeQuality({
      root,
      files: [
        join(CLEAN_ARTEFACTS, "index.html"),
        join(CLEAN_ARTEFACTS, "styles.css"),
        join(CLEAN_ARTEFACTS, "script.js"),
      ],
    });

    expect(result.success).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it("fails for dirty prototype artefacts", async () => {
    const root = join(process.cwd(), "tests", "engine", "fixtures", "prototype-dirty");
    const result = await scanCodeQuality({
      root,
      files: [
        join(DIRTY_ARTEFACTS, "index.html"),
        join(DIRTY_ARTEFACTS, "styles.css"),
        join(DIRTY_ARTEFACTS, "script.js"),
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
      "src/styles/global.css": '@import "tailwindcss";\n@theme {\n  --color-brand-primary: #2563eb;\n}\n',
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
});

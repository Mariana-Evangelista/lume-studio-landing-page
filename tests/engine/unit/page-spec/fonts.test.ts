import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { materializeContent } from "../../../../scripts/design/materialize-content";
import { inspectPrototypeFonts } from "../../../../scripts/page-spec/fonts";
import { PageSpecGeneratorError } from "../../../../scripts/page-spec/errors";
import { runPageSpecGeneration } from "../../../../scripts/page-spec/run";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const FONT_PROTOTYPE = join(process.cwd(), "tests", "engine", "fixtures", "prototype-fonts");
const workspaces: string[] = [];

afterEach(async () => {
  await Promise.all(
    workspaces.splice(0).map((workspace) => rm(workspace, { recursive: true, force: true })),
  );
});

async function workspace(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "page-spec-fonts-"));
  workspaces.push(path);
  return path;
}

async function fontPrototype(): Promise<string> {
  const root = join(await workspace(), "prototype");
  await cp(FONT_PROTOTYPE, root, { recursive: true });
  return root;
}

function specWithFonts() {
  const spec = structuredClone(single) as unknown as {
    designReference: { fonts: unknown[] };
  };
  spec.designReference.fonts = [
    {
      family: "Brand Sans",
      source: "local",
      files: ["fonts/brand.woff2"],
      weights: ["400"],
      styles: ["normal"],
    },
  ];
  return spec;
}

describe("inspectPrototypeFonts", () => {
  it("collects local font families and files from @font-face", () => {
    const result = inspectPrototypeFonts(FONT_PROTOTYPE);

    expect(result.errors).toEqual([]);
    expect(result.fonts).toEqual([
      {
        family: "Brand Sans",
        source: "local",
        files: ["fonts/brand.woff2"],
        weights: ["400"],
        styles: ["normal"],
      },
    ]);
  });

  it("reports a referenced font file that does not exist", async () => {
    const root = await fontPrototype();
    await rm(join(root, "fonts", "brand.woff2"));

    const result = inspectPrototypeFonts(root);

    expect(result.errors.map((error) => error.code)).toContain("font_file_missing");
  });
});

describe("page-spec font evidence", () => {
  it("fails before writing when a prototype font file is missing", async () => {
    const root = await fontPrototype();
    await rm(join(root, "fonts", "brand.woff2"));
    const target = await workspace();
    await writeFile(
      join(target, "rules.md"),
      ["# ACME", "", "- id: acme-saas", "- routes: /"].join("\n"),
      "utf8",
    );

    try {
      await runPageSpecGeneration({
        prototypeRoot: root,
        rulesPath: join(target, "rules.md"),
        outputPath: join(target, "page-spec.json"),
        force: false,
        dryRun: false,
        cwd: target,
        requestSpec: vi.fn(async () => JSON.stringify(single)),
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PageSpecGeneratorError);
      expect((error as PageSpecGeneratorError).code).toBe("font_evidence_missing");
    }

    expect(existsSync(join(target, "page-spec.json"))).toBe(false);
  });

  it("writes the normalized fonts into designReference", async () => {
    const root = await workspace();
    await writeFile(
      join(root, "rules.md"),
      ["# ACME", "", "- id: acme-saas", "- routes: /"].join("\n"),
      "utf8",
    );

    const result = await runPageSpecGeneration({
      prototypeRoot: FONT_PROTOTYPE,
      rulesPath: join(root, "rules.md"),
      outputPath: join(root, "page-spec.json"),
      force: false,
      dryRun: false,
      cwd: root,
      requestSpec: vi.fn(async () => JSON.stringify(single)),
    });

    const written = JSON.parse(await readFile(result.outputPath, "utf8")) as {
      designReference: { fonts: Array<{ family: string }> };
    };
    expect(written.designReference.fonts[0]?.family).toBe("Brand Sans");
  });
});

describe("materializeContent fonts", () => {
  it("installs font files under public/fonts and writes @font-face rules", async () => {
    const root = await workspace();
    const prototypeRoot = await fontPrototype();

    const result = await materializeContent({
      root,
      spec: specWithFonts(),
      prototypeRoot,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(existsSync(join(root, "public", "fonts", "fonts", "brand.woff2"))).toBe(true);
    expect(result.files).toContain("public/fonts/fonts/brand.woff2");

    const css = await readFile(join(root, "src", "styles", "global.css"), "utf8");
    expect(css).toContain('@font-face {');
    expect(css).toContain('font-family: "Brand Sans";');
    expect(css).toContain('url("/fonts/fonts/brand.woff2")');
    expect(css).toContain("@theme");
  });

  it("fails when a declared local font file is absent", async () => {
    const root = await workspace();
    const prototypeRoot = await fontPrototype();
    await rm(join(prototypeRoot, "fonts", "brand.woff2"));

    const result = await materializeContent({
      root,
      spec: specWithFonts(),
      prototypeRoot,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "font_file_missing")).toBe(true);
  });
});

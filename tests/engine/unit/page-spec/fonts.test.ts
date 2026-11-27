import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { materializeContent } from "../../../../scripts/design/materialize-content";
import { localizeRemoteFonts, type FontFetch } from "../../../../scripts/design/remote-fonts";
import { inspectPrototypeFonts } from "../../../../scripts/page-spec/fonts";
import { PageSpecGeneratorError } from "../../../../scripts/page-spec/errors";
import { runPageSpecGeneration } from "../../../../scripts/page-spec/run";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import { validateSpecAssets } from "../../../../src/engine/validators/spec-assets";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const FONT_PROTOTYPE = join(process.cwd(), "tests", "engine", "fixtures", "prototype-fonts");
const PROTOTYPE = join(process.cwd(), "tests", "engine", "fixtures", "prototype");
const GOOGLE_URL = "https://fonts.googleapis.com/css2?family=Brand+Sans:wght@400&display=swap";
const FONT_URL = "https://fonts.gstatic.com/s/brand-sans/v1/brand-sans-latin.woff2";
const GOOGLE_CSS = [
  "@font-face {",
  '  font-family: "Brand Sans";',
  "  font-style: normal;",
  "  font-weight: 400;",
  "  font-display: swap;",
  `  src: url(${FONT_URL}) format("woff2");`,
  "  unicode-range: U+0000-00FF;",
  "}",
].join("\n");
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

async function remotePrototype(): Promise<string> {
  const root = join(await workspace(), "prototype");
  await cp(PROTOTYPE, root, { recursive: true });
  const html = await readFile(join(root, "index.html"), "utf8");
  await writeFile(
    join(root, "index.html"),
    html.replace(
      "<head>",
      `<head>\n    <link href="${GOOGLE_URL}" rel="stylesheet" />`,
    ),
    "utf8",
  );
  return root;
}

function fontFetch(): FontFetch {
  return vi.fn(async (url: string) => {
    if (url === GOOGLE_URL) {
      return {
        ok: true,
        status: 200,
        text: async () => GOOGLE_CSS,
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    }
    if (url === FONT_URL) {
      const buffer = Buffer.concat([Buffer.from("wOF2"), Buffer.alloc(20, 1)]);
      return {
        ok: true,
        status: 200,
        text: async () => "",
        arrayBuffer: async () =>
          buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      };
    }
    throw new Error(`unexpected URL ${url}`);
  });
}

function remoteSpec() {
  const spec = structuredClone(single) as unknown as {
    designReference: { fonts: unknown[] };
  };
  spec.designReference.fonts = [
    {
      family: "Brand Sans",
      source: "remote",
      files: [],
      weights: ["400"],
      styles: [],
      unicodeRanges: [],
      url: GOOGLE_URL,
    },
  ];
  return spec;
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
        unicodeRanges: [],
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
describe("remote Google Fonts", () => {
  it("rejects a remote font before the worktree is created", () => {
    const normalized = normalizePageSpec(remoteSpec());
    if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));

    expect(validateSpecAssets(normalized.data, process.cwd()).map((issue) => issue.code)).toContain(
      "font_not_localized",
    );
  });

  it("inspects a Google Fonts link as a remote family with its CSS URL", async () => {
    const root = await remotePrototype();
    const result = inspectPrototypeFonts(root);

    expect(result.errors).toEqual([]);
    expect(result.fonts).toContainEqual(
      expect.objectContaining({
        family: "Brand Sans",
        source: "remote",
        url: GOOGLE_URL,
      }),
    );
  });

  it("downloads CSS and woff2 files into public/fonts and the worktree cache", async () => {
    const root = await workspace();
    const prototypeRoot = await remotePrototype();
    const inspected = inspectPrototypeFonts(prototypeRoot);

    const localized = await localizeRemoteFonts({
      root,
      fonts: inspected.fonts,
      fetchImpl: fontFetch(),
    });

    expect(localized.errors).toEqual([]);
    expect(localized.fonts).toContainEqual({
      family: "Brand Sans",
      source: "local",
      files: ["public/fonts/brand-sans/400-normal-0.woff2"],
      weights: ["400"],
      styles: ["normal"],
      unicodeRanges: ["U+0000-00FF"],
      display: "swap",
    });
    expect(localized.files).toEqual(["public/fonts/brand-sans/400-normal-0.woff2"]);
    expect(existsSync(join(root, "public", "fonts", "brand-sans", "400-normal-0.woff2"))).toBe(
      true,
    );
    expect(
      existsSync(
        join(root, ".workflow", "fonts-cache", "brand-sans", "400-normal-0.woff2"),
      ),
    ).toBe(true);
  });

  it("fails when the Google Fonts CSS cannot be fetched", async () => {
    const root = await workspace();
    const prototypeRoot = await remotePrototype();
    const inspected = inspectPrototypeFonts(prototypeRoot);

    const localized = await localizeRemoteFonts({
      root,
      fonts: inspected.fonts,
      fetchImpl: vi.fn(async () => {
        throw new Error("network unavailable");
      }),
    });

    expect(localized.errors.map((error) => error.code)).toContain("font_download_failed");
  });

  it("fails when a downloaded file is not a valid font", async () => {
    const root = await workspace();
    const prototypeRoot = await remotePrototype();
    const inspected = inspectPrototypeFonts(prototypeRoot);

    const localized = await localizeRemoteFonts({
      root,
      fonts: inspected.fonts,
      fetchImpl: vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        text: async () => GOOGLE_CSS,
        arrayBuffer: async () =>
          url === FONT_URL
            ? Buffer.from("<html>not a font</html>").buffer
            : new ArrayBuffer(0),
      })),
    });

    expect(localized.errors.map((error) => error.code)).toContain("font_download_failed");
  });

  it("writes local font paths into the generated PageSpec", async () => {
    const root = await workspace();
    const prototypeRoot = await remotePrototype();
    await writeFile(
      join(root, "rules.md"),
      ["# ACME", "", "- id: acme-saas", "- routes: /"].join("\n"),
      "utf8",
    );

    const result = await runPageSpecGeneration({
      prototypeRoot,
      rulesPath: join(root, "rules.md"),
      outputPath: join(root, "page-spec.json"),
      force: false,
      dryRun: false,
      cwd: root,
      fetchImpl: fontFetch(),
      requestSpec: vi.fn(async () => JSON.stringify(single)),
    });

    const written = JSON.parse(await readFile(result.outputPath, "utf8")) as {
      designReference: { fonts: Array<{ source: string; files: string[]; url?: string }> };
    };

    expect(written.designReference.fonts[0]).toMatchObject({
      source: "local",
      files: ["public/fonts/brand-sans/400-normal-0.woff2"],
    });
    expect(written.designReference.fonts[0]?.url).toBeUndefined();
    expect(existsSync(join(root, "public", "fonts", "brand-sans", "400-normal-0.woff2"))).toBe(
      true,
    );
  });

  it("fails page-spec generation before writing when a remote font cannot be downloaded", async () => {
    const root = await workspace();
    const prototypeRoot = await remotePrototype();
    await writeFile(
      join(root, "rules.md"),
      ["# ACME", "", "- id: acme-saas", "- routes: /"].join("\n"),
      "utf8",
    );

    try {
      await runPageSpecGeneration({
        prototypeRoot,
        rulesPath: join(root, "rules.md"),
        outputPath: join(root, "page-spec.json"),
        force: false,
        dryRun: false,
        cwd: root,
        fetchImpl: vi.fn(async () => {
          throw new Error("network unavailable");
        }),
        requestSpec: vi.fn(async () => JSON.stringify(single)),
      });
      expect.unreachable();
    } catch (error) {
      expect((error as PageSpecGeneratorError).code).toBe("font_download_failed");
    }

    expect(existsSync(join(root, "page-spec.json"))).toBe(false);
  });

  it("materializes remote fonts locally instead of keeping remote CSS", async () => {
    const root = await workspace();
    const prototypeRoot = await fontPrototype();
    await mkdir(join(root, "src", "styles"), { recursive: true });
    await writeFile(
      join(root, "src", "styles", "global.css"),
      '@import "tailwindcss";\n@import url("https://fonts.googleapis.com/css2?family=Brand+Sans");\n',
      "utf8",
    );

    const result = await materializeContent({
      root,
      spec: remoteSpec(),
      prototypeRoot,
      fetchImpl: fontFetch(),
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    const css = await readFile(join(root, "src", "styles", "global.css"), "utf8");
    expect(css).toContain('font-family: "Brand Sans";');
    expect(css).toContain('url("/fonts/brand-sans/400-normal-0.woff2")');
    expect(css).toContain("unicode-range: U+0000-00FF;");
    expect(css).not.toContain("fonts.googleapis.com");
    expect(css).not.toContain("fonts.gstatic.com");
    expect(result.files).toContain("public/fonts/brand-sans/400-normal-0.woff2");
  });
});

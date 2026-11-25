import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkLocalization } from "../../../../scripts/design/check-localization";
import multipage from "../../fixtures/page-spec-v2/valid-multipage-multilocale.json" with { type: "json" };
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };
import multi from "../../fixtures/page-spec-v2/valid-multilocale.json" with { type: "json" };

async function writeFiles(root: string, files: Record<string, string>): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function hasError(result: Awaited<ReturnType<typeof checkLocalization>>, code: string): boolean {
  return !result.success && result.errors.some((error) => error.code === code);
}

const MULTI_FILES = {
  "src/i18n/routing.ts": "export const locales = ['en', 'pt-br'];",
  "src/i18n/locale.ts": "export {};",
  "src/i18n/content.ts": "export {};",
  "src/static-data/en/site-content.ts": "export const content = {};",
  "src/static-data/pt-br/site-content.ts": "export const content = {};",
};

describe("checkLocalization", () => {
  it("accepts a valid single-locale project", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-single-"));
    try {
      const result = await checkLocalization({ root, spec: single });
      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("forbids src/i18n in a single-locale project", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-single-i18n-"));
    try {
      await mkdir(join(root, "src/i18n"), { recursive: true });
      const result = await checkLocalization({ root, spec: single });
      expect(hasError(result, "i18n_forbidden")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("forbids hreflang in a single-locale project", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-single-hreflang-"));
    try {
      await writeFiles(root, {
        "src/pages/index.astro": '<link rel="alternate" hreflang="en" href="/" />',
      });
      const result = await checkLocalization({ root, spec: single });
      expect(hasError(result, "hreflang_forbidden")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a valid multi-locale project", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-multi-"));
    try {
      await writeFiles(root, MULTI_FILES);
      const result = await checkLocalization({ root, spec: multi });
      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a multi-page multi-locale project with localized routes", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-multipage-"));
    try {
      await writeFiles(root, MULTI_FILES);
      const result = await checkLocalization({ root, spec: multipage });
      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects page paths prefixed with the default locale", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-page-prefix-"));
    try {
      await writeFiles(root, MULTI_FILES);
      const spec = clone(multipage);
      spec.content.pages[0]!.path = "/en/";
      spec.acceptance.routes = ["/en/", "/about/", "/pt-br/", "/pt-br/about/"];
      const result = await checkLocalization({ root, spec });
      expect(hasError(result, "default_locale_prefix_forbidden")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires i18n modules for multi-locale projects", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-multi-i18n-"));
    try {
      await writeFiles(root, {
        "src/static-data/en/site-content.ts": "export const content = {};",
        "src/static-data/pt-br/site-content.ts": "export const content = {};",
      });
      const result = await checkLocalization({ root, spec: multi });
      expect(hasError(result, "i18n_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires content for every non-default locale", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-multi-content-"));
    try {
      await writeFiles(root, {
        ...MULTI_FILES,
        "src/static-data/pt-br/site-content.ts": "",
      });
      await rm(join(root, "src/static-data/pt-br/site-content.ts"), { force: true });
      const result = await checkLocalization({ root, spec: multi });
      expect(hasError(result, "locale_content_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a default-locale prefix in multi-locale projects", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-multi-prefix-"));
    try {
      await writeFiles(root, MULTI_FILES);
      const spec = clone(multi);
      spec.acceptance.routes = ["/", "/en/", "/pt-br/"];
      const result = await checkLocalization({ root, spec });
      expect(hasError(result, "default_locale_prefix_forbidden")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires a route for every non-default locale", async () => {
    const root = await mkdtemp(join(tmpdir(), "localization-multi-route-"));
    try {
      await writeFiles(root, MULTI_FILES);
      const spec = clone(multi);
      spec.acceptance.routes = ["/"];
      const result = await checkLocalization({ root, spec });
      expect(hasError(result, "locale_route_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import type { DesignManifest, PageSpecV2 } from "../../../../src/engine/schemas";
import {
  enrichDesignManifest,
  generateDesignManifests,
  planDesignManifests,
  validateManifestAgainstSpec,
} from "../../../../src/mastra/workflows/steps/design-manifest-plan";
import {
  pageDesignManifestPath,
  resolveDesignManifestPath,
  selectDesignManifestPath,
} from "../../../../src/mastra/workflows/steps/visual-gate-plan";
import { copyDesignArtifacts, writeTaskBrief } from "../../../../src/mastra/workflows/tasks";
import multiPage from "../../fixtures/page-spec-v2/valid-multipage-multilocale.json" with { type: "json" };
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

function specOf(input: unknown): PageSpecV2 {
  const normalized = normalizePageSpec(input);
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

describe("planDesignManifests", () => {
  it("plans one canonical manifest and screenshot directory per page", () => {
    const targets = planDesignManifests(specOf(multiPage));

    expect(targets).toEqual([
      {
        pageId: "index",
        entry: "index.html",
        manifestPath: ".workflow/design-manifests/index.json",
        screenshotDir: ".workflow/prototype-screenshots/index",
      },
      {
        pageId: "about",
        entry: "about.html",
        manifestPath: ".workflow/design-manifests/about.json",
        screenshotDir: ".workflow/prototype-screenshots/about",
      },
    ]);
  });

  it("uses the canonical index page id for a single-page spec", () => {
    const targets = planDesignManifests(specOf(single));

    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({
      pageId: "index",
      entry: "index.html",
      manifestPath: ".workflow/design-manifests/index.json",
    });
  });

  it("plans nothing for image references", () => {
    const spec = specOf({
      schemaVersion: 2,
      project: {
        id: "image-project",
        name: "Image",
        siteType: "landing",
        defaultLocale: "en",
        locales: ["en"],
      },
      designReference: {
        type: "image",
        imagePath: "design/reference.png",
        viewport: { width: 1200, height: 900 },
      },
      content: { sections: [{ id: "hero", type: "hero", order: 0 }] },
      libraries: { allowed: ["astro"] },
      seo: { title: "Image", description: "Image spec." },
      acceptance: { routes: ["/"] },
    });

    expect(planDesignManifests(spec)).toEqual([]);
  });
});

describe("design manifest spec contract", () => {
  const manifest: DesignManifest = {
    version: 1,
    generatedAt: "2026-01-01T00:00:00.000Z",
    prototypeHash: "sha256:test",
    viewports: [
      { name: "desktop", width: 1440, height: 1024, deviceScaleFactor: 1, isMobile: false },
    ],
    sections: [
      {
        id: "hero",
        selector: '[data-section="hero"]',
        boundingBoxes: {},
        tokens: {},
        aria: {},
        animations: [],
        interactions: [],
        screenshots: {},
        copyKeys: [],
        texts: {},
      },
    ],
    globalTokens: {},
    fonts: [],
    notes: [],
    pageTexts: {},
  };

  it("adds PageSpec copy keys and fonts to the manifest", () => {
    const enriched = enrichDesignManifest(
      manifest,
      [
        {
          id: "hero",
          type: "hero",
          order: 0,
          copyKey: "pages.index.sections.hero",
          responsive: {},
        },
      ],
      [
        {
          family: "Cormorant Garamond",
          source: "local",
          files: ["fonts/cormorant.woff2"],
          weights: ["400"],
          styles: ["normal"],
          unicodeRanges: [],
        },
      ],
    );

    expect(enriched.sections[0]?.copyKeys).toEqual(["pages.index.sections.hero"]);
    expect(enriched.fonts[0]?.family).toBe("Cormorant Garamond");
    expect(
      validateManifestAgainstSpec(enriched, [
        {
          id: "hero",
          type: "hero",
          order: 0,
          copyKey: "pages.index.sections.hero",
          responsive: {},
        },
      ]),
    ).toEqual([]);
  });

  it("rejects a manifest with extra or reordered sections", () => {
    const sections = [
      { id: "hero", type: "hero", order: 0, copyKey: "hero", responsive: {} },
      { id: "features", type: "features", order: 1, copyKey: "features", responsive: {} },
    ];

    expect(validateManifestAgainstSpec(manifest, sections).join(" ")).toContain(
      "do not match PageSpec sections",
    );
  });
});

describe("generateDesignManifests", () => {
  it("fails fast when no section root carries data-section", async () => {
    const root = await mkdtemp(join(tmpdir(), "markup-guard-"));
    try {
      await writeFile(join(root, "index.html"), "<!doctype html><h1>Prototype</h1>");
      await writeFile(join(root, "copy.json"), JSON.stringify({ hero: { headline: "Hello" } }));
      await mkdir(join(root, "screenshots"), { recursive: true });
      await writeFile(join(root, "screenshots", "index--desktop.png"), "");

      await expect(
        generateDesignManifests(specOf(single), { cwd: root, prototypeRoot: root }),
      ).rejects.toThrow(/section_markup_missing[\s\S]*hero, features/);
      expect(existsSync(join(root, ".workflow", "design-manifests"))).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("design manifest selection", () => {
  it("always resolves the canonical page manifest", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "manifest-select-"));
    try {
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await mkdir(join(worktree, ".workflow", "design-manifests"), { recursive: true });
      await writeFile(join(worktree, pageDesignManifestPath("index")), "{}");

      expect(selectDesignManifestPath(worktree, "index")).toBe(
        ".workflow/design-manifests/index.json",
      );
      expect(selectDesignManifestPath(worktree)).toBe(".workflow/design-manifests/index.json");
      expect(resolveDesignManifestPath(worktree, "index")).toBe(
        ".workflow/design-manifests/index.json",
      );
      expect(resolveDesignManifestPath(worktree, "about")).toBeUndefined();
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("reports the expected page manifest when nothing exists", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "manifest-missing-"));
    try {
      expect(selectDesignManifestPath(worktree, "about")).toBe(
        ".workflow/design-manifests/about.json",
      );
      expect(resolveDesignManifestPath(worktree, "about")).toBeUndefined();
      expect(selectDesignManifestPath(worktree)).toBe(".workflow/design-manifests/index.json");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

describe("writeTaskBrief", () => {
  it("records the page route, locale, canonical page manifest and exclusive generated files", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "task-brief-"));
    try {
      const path = await writeTaskBrief(worktree, {
        runId: "run-1",
        pageSpec: specOf(multiPage),
        designManifestPath: pageDesignManifestPath("about"),
        task: {
          id: "task-about",
          title: "Build about",
          description: "Build the about page.",
          agent: "astro-builder",
          pageId: "about",
          sectionId: "about",
          files: { owned: ["src/pages/about.astro"], readOnly: [] },
          acceptance: ["The about page renders."],
          behaviors: [],
          skills: [],
          dependsOn: [],
          status: "pending",
        },
      });

      const brief = JSON.parse(await readFile(path, "utf8")) as {
        page?: { id: string; path: string; locale: string };
        designManifestPath?: string;
        localization: { mode: string; locales: string[] };
        quality: { gate: string; rules: string[] };
        generated: string[];
        missingSpecScope: string;
      };

      expect(path).toBe(join(worktree, ".workflow", "task.json"));
      expect(brief.page).toEqual({ id: "about", path: "/about/", locale: "en" });
      expect(brief.designManifestPath).toBe(".workflow/design-manifests/about.json");
      expect(brief.localization).toMatchObject({
        mode: "multi",
        locales: ["en", "pt-br"],
      });
      expect(brief.quality.gate).toBe("npm run check:code-quality");
      expect(brief.quality.rules.join(" ")).toContain("read-only evidence");
      expect(brief.generated).toEqual([
        "src/styles/global.css",
        "src/config/site.ts",
        "src/static-data/pages.ts",
      ]);
      expect(brief.missingSpecScope).toContain("block this task");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

describe("copyDesignArtifacts", () => {
  it("copies manifests, screenshots and the design report into the worktree", async () => {
    const source = await mkdtemp(join(tmpdir(), "artifacts-source-"));
    const worktree = await mkdtemp(join(tmpdir(), "artifacts-worktree-"));

    try {
      await mkdir(join(source, ".workflow", "design-manifests"), {
        recursive: true,
      });
      await mkdir(join(source, ".workflow", "prototype-screenshots", "index"), {
        recursive: true,
      });
      await writeFile(
        join(source, ".workflow", "design-manifests", "index.json"),
        '{"page":"index"}',
      );
      await writeFile(
        join(source, ".workflow", "prototype-screenshots", "index", "index--desktop.png"),
        "png",
      );
      await writeFile(
        join(source, ".workflow", "design-report.json"),
        '{"qualityGateResult":"pass"}',
      );
      await mkdir(join(source, "public", "fonts", "brand-sans"), { recursive: true });
      await writeFile(join(source, "public", "fonts", "brand-sans", "400-normal-0.woff2"), "woff");
      await writeFile(join(source, ".workflow", "design-manifest.json"), '{"legacy":true}');
      await writeFile(
        join(source, ".workflow", "design-manifests", "home.json"),
        '{"legacy":true}',
      );

      await copyDesignArtifacts(source, worktree);

      expect(
        await readFile(join(worktree, ".workflow", "design-manifests", "index.json"), "utf8"),
      ).toBe('{"page":"index"}');
      expect(
        await readFile(
          join(worktree, ".workflow", "prototype-screenshots", "index", "index--desktop.png"),
          "utf8",
        ),
      ).toBe("png");
      expect(await readFile(join(worktree, ".workflow", "design-report.json"), "utf8")).toContain(
        "qualityGateResult",
      );
      expect(
        await readFile(
          join(worktree, "public", "fonts", "brand-sans", "400-normal-0.woff2"),
          "utf8",
        ),
      ).toBe("woff");
      expect(existsSync(join(worktree, ".workflow", "design-manifest.json"))).toBe(false);
      expect(existsSync(join(worktree, ".workflow", "design-manifests", "home.json"))).toBe(false);
    } finally {
      await rm(source, { recursive: true, force: true });
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

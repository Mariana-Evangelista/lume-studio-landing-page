import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import type { PageSpecV2 } from "../../../../src/engine/schemas";
import {
  generateDesignManifests,
  planDesignManifests,
  shouldWriteLegacyManifest,
} from "../../../../src/mastra/workflows/steps/design-manifest-plan";
import {
  LEGACY_DESIGN_MANIFEST_PATH,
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
  it("plans one manifest and screenshot directory per page", () => {
    const targets = planDesignManifests(specOf(multiPage));

    expect(targets).toEqual([
      {
        pageId: "home",
        entry: "index.html",
        manifestPath: ".workflow/design-manifests/home.json",
        screenshotDir: ".workflow/prototype-screenshots/home",
      },
      {
        pageId: "about",
        entry: "about.html",
        manifestPath: ".workflow/design-manifests/about.json",
        screenshotDir: ".workflow/prototype-screenshots/about",
      },
    ]);
    expect(shouldWriteLegacyManifest(targets)).toBe(false);
  });

  it("keeps the legacy single manifest for one page", () => {
    const targets = planDesignManifests(specOf(single));

    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({
      pageId: "home",
      entry: "index.html",
      manifestPath: ".workflow/design-manifests/home.json",
    });
    expect(shouldWriteLegacyManifest(targets)).toBe(true);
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

describe("generateDesignManifests", () => {
  it("fails fast when no section root carries data-section", async () => {
    const root = await mkdtemp(join(tmpdir(), "markup-guard-"));
    try {
      await writeFile(join(root, "index.html"), "<!doctype html><h1>Prototype</h1>");
      await writeFile(join(root, "copy.json"), JSON.stringify({ hero: { headline: "Hello" } }));
      await mkdir(join(root, "screenshots"), { recursive: true });
      await writeFile(join(root, "screenshots", "home--desktop.png"), "");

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
  it("requires a page manifest for non-home pages and allows the home legacy fallback", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "manifest-select-"));
    try {
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(join(worktree, LEGACY_DESIGN_MANIFEST_PATH), "{}");

      expect(selectDesignManifestPath(worktree, "about")).toBe(pageDesignManifestPath("about"));
      expect(selectDesignManifestPath(worktree, "home")).toBe(LEGACY_DESIGN_MANIFEST_PATH);

      await mkdir(join(worktree, ".workflow", "design-manifests"), {
        recursive: true,
      });
      await writeFile(join(worktree, pageDesignManifestPath("about")), "{}");

      expect(selectDesignManifestPath(worktree, "about")).toBe(
        ".workflow/design-manifests/about.json",
      );
      expect(resolveDesignManifestPath(worktree, "about")).toBe(
        ".workflow/design-manifests/about.json",
      );
      expect(resolveDesignManifestPath(worktree, "home")).toBe(LEGACY_DESIGN_MANIFEST_PATH);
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
      expect(selectDesignManifestPath(worktree)).toBe(LEGACY_DESIGN_MANIFEST_PATH);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

describe("writeTaskBrief", () => {
  it("records the page route, locale and page manifest", async () => {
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
      };

      expect(path).toBe(join(worktree, ".workflow", "task.json"));
      expect(brief.page).toEqual({ id: "about", path: "/about/", locale: "en" });
      expect(brief.designManifestPath).toBe(".workflow/design-manifests/about.json");
      expect(brief.localization).toMatchObject({
        mode: "multi",
        locales: ["en", "pt-br"],
      });
      expect(brief.quality.gate).toBe("npm run check:code-quality");
      expect(brief.quality.rules.join(" ")).toContain("never read, copy or transcribe prototype");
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
      await mkdir(join(source, ".workflow", "prototype-screenshots", "home"), { recursive: true });
      await writeFile(
        join(source, ".workflow", "design-manifests", "home.json"),
        '{"page":"home"}',
      );
      await writeFile(
        join(source, ".workflow", "prototype-screenshots", "home", "home--desktop.png"),
        "png",
      );
      await writeFile(
        join(source, ".workflow", "design-report.json"),
        '{"qualityGateResult":"pass"}',
      );

      await copyDesignArtifacts(source, worktree);

      expect(
        await readFile(join(worktree, ".workflow", "design-manifests", "home.json"), "utf8"),
      ).toBe('{"page":"home"}');
      expect(
        await readFile(
          join(worktree, ".workflow", "prototype-screenshots", "home", "home--desktop.png"),
          "utf8",
        ),
      ).toBe("png");
      expect(await readFile(join(worktree, ".workflow", "design-report.json"), "utf8")).toContain(
        "qualityGateResult",
      );
    } finally {
      await rm(source, { recursive: true, force: true });
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

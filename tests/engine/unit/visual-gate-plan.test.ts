import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../src/engine/normalizers/page-spec-v2";
import {
  DesignManifestSchema,
  PageSpecV2Schema,
  type DesignManifest,
  type PageSpecV2,
} from "../../../src/engine/schemas";
import { toGateError } from "../../../src/mastra/workflows/steps/gate-utils";
import { runVisualGate } from "../../../src/mastra/workflows/steps/visual-gate";
import { comparePngImages } from "../../../src/mastra/workflows/steps/visual-compare";
import {
  DEFAULT_GATE_VIEWPORTS,
  resolveExistingScreenshot,
  resolveGateViewports,
  resolveManifestSection,
  resolveScreenshotCandidates,
  resolveTargetPage,
  resolveTargetSections,
  resolveVisualReferenceMode,
} from "../../../src/mastra/workflows/steps/visual-gate-plan";

async function loadJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(join(process.cwd(), path), "utf8"));
}

async function prototypeSpec(): Promise<PageSpecV2> {
  const normalized = normalizePageSpec(
    await loadJson("tests/engine/fixtures/page-spec-v2/valid-single-locale.json"),
  );
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

async function imageSpec(): Promise<PageSpecV2> {
  const normalized = normalizePageSpec(
    await loadJson("tests/engine/fixtures/valid/landing-page-example.json"),
  );
  if (!normalized.success) {
    throw new Error(JSON.stringify(normalized.errors));
  }
  return normalized.data;
}

function specWithBoundingBox(): PageSpecV2 {
  return PageSpecV2Schema.parse({
    schemaVersion: 2,
    project: {
      id: "legacy-image",
      name: "Legacy Image",
      siteType: "landing",
      baseUrl: "https://example.com",
      defaultLocale: "en",
      locales: ["en"],
    },
    designReference: {
      type: "image",
      imagePath: "design/reference.png",
      viewport: { width: 1200, height: 900 },
    },
    content: {
      sections: [
        {
          id: "hero",
          type: "hero",
          order: 0,
          boundingBox: { x: 10, y: 20, width: 800, height: 400 },
        },
      ],
    },
    libraries: { allowed: ["astro"] },
    seo: { title: "Legacy", description: "Legacy image spec." },
    acceptance: { routes: ["/"] },
  });
}

async function manifest(): Promise<DesignManifest> {
  return DesignManifestSchema.parse(
    await loadJson("tests/engine/fixtures/page-spec-v2/design-manifest.example.json"),
  );
}

describe("visual gate viewport resolution", () => {
  it("uses the prototype reference viewports and includes laptop", async () => {
    const viewports = resolveGateViewports(await prototypeSpec());

    expect(viewports.map((viewport) => viewport.name)).toEqual([
      "desktop",
      "laptop",
      "tablet",
      "mobile",
    ]);
    expect(viewports.find((viewport) => viewport.name === "laptop")).toMatchObject({
      width: 1280,
      height: 800,
    });
  });

  it("falls back to the manifest viewports when the reference omits them", async () => {
    const spec = await prototypeSpec();
    if (spec.designReference.type !== "prototype") throw new Error("expected prototype");
    const reference = { ...spec.designReference };
    delete reference.viewports;
    const withoutViewports: PageSpecV2 = {
      ...spec,
      designReference: reference,
    };

    const viewports = resolveGateViewports(withoutViewports, await manifest());

    expect(viewports.map((viewport) => viewport.name)).toEqual([
      "desktop",
      "laptop",
      "tablet",
      "mobile",
    ]);
  });

  it("defaults to the four gate viewports including laptop", async () => {
    const spec = await prototypeSpec();
    if (spec.designReference.type !== "prototype") throw new Error("expected prototype");
    const reference = { ...spec.designReference };
    delete reference.viewports;
    const withoutViewports: PageSpecV2 = { ...spec, designReference: reference };

    const viewports = resolveGateViewports(withoutViewports);

    expect(viewports).toEqual(DEFAULT_GATE_VIEWPORTS);
    expect(viewports.find((viewport) => viewport.name === "laptop")).toMatchObject({
      width: 1280,
      height: 800,
    });
  });

  it("uses the image reference viewport for legacy specs", async () => {
    const viewports = resolveGateViewports(await imageSpec());

    expect(viewports).toEqual([
      {
        name: "reference",
        width: 1440,
        height: 1200,
        deviceScaleFactor: 1,
        isMobile: false,
      },
    ]);
  });
});

describe("visual gate mode selection", () => {
  it("selects prototype mode for a v2 prototype spec", async () => {
    expect(resolveVisualReferenceMode(await prototypeSpec()).mode).toBe("prototype");
  });

  it("selects legacy image mode for a v1 spec normalized to v2", async () => {
    expect(resolveVisualReferenceMode(await imageSpec()).mode).toBe("image");
  });
});

describe("target page resolution", () => {
  it("resolves the implicit landing page from content.sections", async () => {
    const spec = await prototypeSpec();

    expect(spec.content.pages).toEqual([]);
    expect(resolveTargetPage(spec, "index")).toMatchObject({
      id: "index",
      path: "/",
      name: spec.project.name,
      type: "landing",
    });
    expect(resolveTargetPage(spec, "index")?.sections).toEqual(spec.content.sections);
    expect(resolveTargetSections(spec, "index")).toEqual(spec.content.sections);
  });

  it("does not invent a page for an unknown id", async () => {
    expect(resolveTargetPage(await prototypeSpec(), "missing-page")).toBeUndefined();
  });
});

describe("visual screenshot path resolution", () => {
  it("prefers the manifest section screenshot and keeps fallbacks in order", async () => {
    const spec = await prototypeSpec();
    const desktop = resolveGateViewports(spec).find((viewport) => viewport.name === "desktop");
    if (!desktop) throw new Error("missing desktop viewport");

    const candidates = resolveScreenshotCandidates({
      pageSpec: spec,
      manifest: await manifest(),
      sectionId: "hero",
      viewport: desktop,
    });

    expect(candidates[0]).toEqual({
      relativePath: "prototype/screenshots/home--desktop.png",
      source: "manifest-section",
    });
    expect(candidates.map((candidate) => candidate.relativePath)).toContain(
      "prototype/screenshots/index--desktop--hero.png",
    );
    expect(candidates.find((candidate) => candidate.source === "page-full")?.crop).toEqual({
      x: 0,
      y: 0,
      width: 1440,
      height: 800,
    });
  });

  it("accepts capture-style manifest paths relative to the prototype root", async () => {
    const spec = await prototypeSpec();
    const base = await manifest();
    const withCapturePath: DesignManifest = {
      ...base,
      sections: base.sections.map((section) =>
        section.id === "hero"
          ? {
              ...section,
              screenshots: {
                ...section.screenshots,
                desktop: "screenshots/home--desktop--hero.png",
              },
            }
          : section,
      ),
    };
    const desktop = resolveGateViewports(spec)[0];

    const candidates = resolveScreenshotCandidates({
      pageSpec: spec,
      manifest: withCapturePath,
      sectionId: "hero",
      viewport: desktop,
    });

    expect(candidates[0]).toEqual({
      relativePath: "prototype/screenshots/home--desktop--hero.png",
      source: "manifest-section",
    });
  });

  it("resolves the first existing screenshot under the worktree", async () => {
    const spec = await prototypeSpec();
    const desktop = resolveGateViewports(spec)[0];
    const candidates = resolveScreenshotCandidates({
      pageSpec: spec,
      manifest: await manifest(),
      sectionId: "hero",
      viewport: desktop,
    });
    const worktree = await mkdtemp(join(tmpdir(), "visual-plan-"));

    try {
      await mkdir(join(worktree, "prototype", "screenshots"), { recursive: true });
      await writeFile(
        join(worktree, "prototype", "screenshots", "index--desktop--hero.png"),
        "not-a-real-image",
      );

      const resolved = resolveExistingScreenshot(worktree, candidates);
      expect(resolved?.relativePath).toBe("prototype/screenshots/index--desktop--hero.png");
      expect(resolved?.source).toBe("page-section");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("uses a legacy image crop only when the section has a bounding box", async () => {
    const spec = specWithBoundingBox();
    const viewport = resolveGateViewports(spec)[0];

    expect(resolveScreenshotCandidates({ pageSpec: spec, sectionId: "hero", viewport })).toEqual([
      {
        relativePath: "design/reference.png",
        source: "legacy-image",
        crop: { x: 10, y: 20, width: 800, height: 400 },
      },
    ]);

    expect(
      resolveScreenshotCandidates({
        pageSpec: await imageSpec(),
        sectionId: "hero",
        viewport,
      }),
    ).toEqual([]);
  });

  it("matches manifest sections by exact or page-prefixed id", async () => {
    const base = await manifest();
    expect(resolveManifestSection(base, "home", "hero")?.id).toBe("hero");

    const prefixed: DesignManifest = {
      ...base,
      sections: base.sections.map((section) => ({ ...section, id: "home--hero" })),
    };
    expect(resolveManifestSection(prefixed, "home", "hero")?.id).toBe("home--hero");
  });
});

describe("visual gate skip behavior", () => {
  it("fails when the prototype manifest is absent", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "visual-gate-skip-"));

    try {
      const result = await runVisualGate({
        worktreePath: worktree,
        pageSpec: await prototypeSpec(),
        sectionId: "hero",
      });

      expect(result.ok).toBe(false);
      expect(result.status).toBe("failed");
      expect(result.summary).toContain("design-manifests/index.json was not found");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("skips placeholder screenshots from the sample prototype", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "visual-gate-placeholder-"));

    try {
      await mkdir(join(worktree, ".workflow", "design-manifests"), { recursive: true });
      await mkdir(join(worktree, "prototype", "screenshots"), {
        recursive: true,
      });
      await writeFile(
        join(worktree, ".workflow", "design-manifests", "index.json"),
        JSON.stringify(await manifest()),
      );
      const placeholder = await sharp({
        create: {
          width: 1,
          height: 1,
          channels: 3,
          background: { r: 255, g: 255, b: 255 },
        },
      })
        .png()
        .toBuffer();
      await writeFile(join(worktree, "prototype", "screenshots", "home--desktop.png"), placeholder);

      const result = await runVisualGate({
        worktreePath: worktree,
        pageSpec: await prototypeSpec(),
        sectionId: "hero",
      });

      expect(result.ok).toBe(true);
      expect(result.status).toBe("skipped");
      expect(result.warnings.join(" ")).toContain("placeholder");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("skips a global task without touching the filesystem", async () => {
    const result = await runVisualGate({
      worktreePath: join(tmpdir(), "does-not-exist"),
      pageSpec: await prototypeSpec(),
      sectionId: "global",
    });

    expect(result).toMatchObject({ ok: true, status: "skipped" });
  });

  it("resolves the implicit landing page before comparing content", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "visual-gate-implicit-page-"));

    try {
      await mkdir(join(worktree, ".workflow", "design-manifests"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "design-manifests", "index.json"),
        JSON.stringify(await manifest()),
      );

      const result = await runVisualGate({
        worktreePath: worktree,
        pageSpec: await prototypeSpec(),
        pageId: "index",
        sectionId: "hero",
      });

      expect(result.ok).toBe(false);
      expect(result.summary).not.toContain("was not found");
      if (!result.ok) {
        expect(result.gateError.source).toBe("engine");
        expect(result.summary).toContain("no reference screenshots");
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("classifies an unknown page as an engine failure", async () => {
    const result = await runVisualGate({
      worktreePath: join(tmpdir(), "does-not-exist"),
      pageSpec: await prototypeSpec(),
      pageId: "missing-page",
      sectionId: "hero",
    });

    expect(result.ok).toBe(false);
    expect(result.summary).toContain("was not found");
    if (!result.ok) expect(result.gateError.source).toBe("engine");
  });

  it("reads the canonical manifest for the task page", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "visual-gate-page-manifest-"));
    try {
      await mkdir(join(worktree, ".workflow", "design-manifests"), {
        recursive: true,
      });
      await writeFile(
        join(worktree, ".workflow", "design-manifests", "index.json"),
        JSON.stringify(await manifest()),
      );

      const normalized = normalizePageSpec(
        await loadJson("tests/engine/fixtures/page-spec-v2/valid-multipage-multilocale.json"),
      );
      if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));

      const result = await runVisualGate({
        worktreePath: worktree,
        pageSpec: normalized.data,
        pageId: "index",
        sectionId: "hero",
      });

      expect(result.ok).toBe(false);
      expect(result.summary).toContain("no reference screenshots");
      expect(result.warnings.join(" ")).not.toContain("was not found");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("gate error payload", () => {
  it("captures gate, command, exit code, artifacts and output", () => {
    const error = Object.assign(new Error("playwright failed"), {
      code: 1,
      stdout: "1 failed",
      stderr: "expect(received).toBeVisible()",
    });

    const payload = toGateError({
      gate: "behavior",
      command: "npx playwright test tests/project/e2e",
      error,
      artifacts: ["test-results", "playwright-report"],
    });

    expect(payload).toMatchObject({
      gate: "behavior",
      command: "npx playwright test tests/project/e2e",
      exitCode: 1,
      artifacts: ["test-results", "playwright-report"],
      stdout: "1 failed",
      stderr: "expect(received).toBeVisible()",
    });
    expect(payload.summary).toContain("playwright failed");
  });

  it("works for an explicit summary without a thrown error", () => {
    const payload = toGateError({
      gate: "visual",
      command: "prototype-section-compare",
      summary: "desktop: 20.00% > 10.00%",
      artifacts: ["test-results/visual/diff-hero-desktop.png"],
    });

    expect(payload).toEqual({
      gate: "visual",
      command: "prototype-section-compare",
      exitCode: undefined,
      summary: "desktop: 20.00% > 10.00%",
      artifacts: ["test-results/visual/diff-hero-desktop.png"],
      stdout: undefined,
      stderr: undefined,
      source: "code",
      attempt: undefined,
      recordedAt: expect.any(String),
    });
  });
});

describe("screenshot comparison", () => {
  it("reports zero difference for identical images", async () => {
    const image = await sharp({
      create: {
        width: 24,
        height: 16,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();

    const comparison = await comparePngImages(image, image);

    expect(comparison.diffRatio).toBe(0);
    expect(comparison.resized).toBe(false);
  });

  it("reports a difference for a different image", async () => {
    const red = await sharp({
      create: {
        width: 24,
        height: 16,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();
    const blue = await sharp({
      create: {
        width: 24,
        height: 16,
        channels: 3,
        background: { r: 0, g: 0, b: 255 },
      },
    })
      .png()
      .toBuffer();

    const comparison = await comparePngImages(red, blue);

    expect(comparison.diffRatio).toBeGreaterThan(0.5);
  });

  it("scales a mismatched viewport proportionally instead of stretching it", async () => {
    const reference = await sharp({
      create: {
        width: 24,
        height: 16,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();
    const widerActual = await sharp({
      create: {
        width: 48,
        height: 32,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();

    const comparison = await comparePngImages(reference, widerActual);

    expect(comparison.resized).toBe(true);
    expect(comparison.diffRatio).toBe(0);
  });

  it("pads a taller actual image and reports the height delta", async () => {
    const reference = await sharp({
      create: {
        width: 24,
        height: 16,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();
    const tallerActual = await sharp({
      create: {
        width: 24,
        height: 32,
        channels: 3,
        background: { r: 0, g: 0, b: 255 },
      },
    })
      .png()
      .toBuffer();

    const comparison = await comparePngImages(reference, tallerActual);

    expect(comparison.resized).toBe(true);
    expect(comparison.height).toBe(32);
    expect(comparison.heightDeltaRatio).toBe(1);
    expect(comparison.diffRatio).toBeGreaterThan(0.4);
  });
});

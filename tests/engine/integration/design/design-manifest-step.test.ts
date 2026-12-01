import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runDesignManifestStep } from "../../../../src/mastra/workflows/steps/design-manifest-step";
import { generateDesignManifests } from "../../../../src/mastra/workflows/steps/design-manifest-plan";
import { PageSpecV2Schema } from "../../../../src/engine/schemas";
import multiPage from "../../fixtures/page-spec-v2/valid-multipage-multilocale.json" with { type: "json" };
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

const PROTOTYPE = join(__dirname, "../../fixtures/prototype");
const MULTIPAGE_PROTOTYPE = join(__dirname, "../../fixtures/prototype-multipage");

describe("design-manifest-step", () => {
  it("writes one manifest and screenshot set per page", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "design-manifests-multi-"));
    try {
      await runDesignManifestStep(
        { runId: "run-multi", pageSpec: multiPage, projectId: "acme-multipage" },
        { cwd, prototypeRoot: MULTIPAGE_PROTOTYPE },
      );

      const manifestDir = join(cwd, ".workflow", "design-manifests");
      expect((await readdir(manifestDir)).sort()).toEqual(["about.json", "index.json"]);
      expect(existsSync(join(cwd, ".workflow", "design-manifest.json"))).toBe(false);

      const index = JSON.parse(
        await readFile(join(manifestDir, "index.json"), "utf8"),
      ) as { sections: Array<{ id: string; copyKeys: string[] }> };
      const about = JSON.parse(
        await readFile(join(manifestDir, "about.json"), "utf8"),
      ) as { sections: Array<{ id: string }> };

      expect(index.sections.map((section) => section.id)).toContain("hero");
      expect(about.sections.map((section) => section.id)).toContain("about");
      expect(index.sections.every((section) => section.copyKeys.length > 0)).toBe(true);
      expect(
        existsSync(
          join(
            cwd,
            ".workflow",
            "prototype-screenshots",
            "index",
            "index--desktop.png",
          ),
        ),
      ).toBe(true);
      expect(
        existsSync(
          join(
            cwd,
            ".workflow",
            "prototype-screenshots",
            "about",
            "about--desktop.png",
          ),
        ),
      ).toBe(true);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }, 240_000);

  it("writes only the canonical page manifest for a single page", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "design-manifests-single-"));
    try {
      await runDesignManifestStep(
        { runId: "run-single", pageSpec: single, projectId: "acme-saas" },
        { cwd, prototypeRoot: PROTOTYPE },
      );

      const manifestDir = join(cwd, ".workflow", "design-manifests");
      expect((await readdir(manifestDir)).sort()).toEqual(["index.json"]);
      expect(existsSync(join(cwd, ".workflow", "design-manifest.json"))).toBe(false);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }, 240_000);

  it("reuses the cached manifests when the prototype is unchanged", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "design-manifests-reuse-"));
    try {
      const spec = PageSpecV2Schema.parse(single);
      const first = await generateDesignManifests(spec, { cwd, prototypeRoot: PROTOTYPE });
      expect(first.reused).toBe(false);

      const second = await generateDesignManifests(spec, { cwd, prototypeRoot: PROTOTYPE });
      expect(second.reused).toBe(true);
      expect(second.targets.map((target) => target.manifestPath)).toEqual(
        first.targets.map((target) => target.manifestPath),
      );

      const forced = await generateDesignManifests(spec, {
        cwd,
        prototypeRoot: PROTOTYPE,
        reuse: false,
      });
      expect(forced.reused).toBe(false);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }, 240_000);
});

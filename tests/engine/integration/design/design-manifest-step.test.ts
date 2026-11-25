import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runDesignManifestStep } from "../../../../src/mastra/workflows/steps/design-manifest-step";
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
      expect((await readdir(manifestDir)).sort()).toEqual(["about.json", "home.json"]);
      expect(existsSync(join(cwd, ".workflow", "design-manifest.json"))).toBe(false);

      const home = JSON.parse(
        await readFile(join(manifestDir, "home.json"), "utf8"),
      ) as { sections: Array<{ id: string }> };
      const about = JSON.parse(
        await readFile(join(manifestDir, "about.json"), "utf8"),
      ) as { sections: Array<{ id: string }> };

      expect(home.sections.map((section) => section.id)).toContain("hero");
      expect(about.sections.map((section) => section.id)).toContain("about");
      expect(
        existsSync(
          join(
            cwd,
            ".workflow",
            "prototype-screenshots",
            "home",
            "home--desktop.png",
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

  it("also writes the legacy manifest when there is a single page", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "design-manifests-single-"));
    try {
      await runDesignManifestStep(
        { runId: "run-single", pageSpec: single, projectId: "acme-saas" },
        { cwd, prototypeRoot: PROTOTYPE },
      );

      const pageManifest = join(
        cwd,
        ".workflow",
        "design-manifests",
        "home.json",
      );
      const legacyManifest = join(cwd, ".workflow", "design-manifest.json");

      expect(existsSync(pageManifest)).toBe(true);
      expect(existsSync(legacyManifest)).toBe(true);
      expect(await readFile(legacyManifest, "utf8")).toBe(
        await readFile(pageManifest, "utf8"),
      );
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }, 240_000);
});

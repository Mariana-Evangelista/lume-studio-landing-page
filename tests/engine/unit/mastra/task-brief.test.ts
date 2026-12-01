import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../../src/engine/normalizers/page-spec-v2";
import type { WorkflowTask } from "../../../../src/engine/schemas";
import { writeTaskBrief } from "../../../../src/mastra/workflows/tasks";
import single from "../../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

function task(): WorkflowTask {
  return {
    id: "02-hero",
    title: "Hero",
    description: "Build the hero.",
    agent: "astro-builder",
    pageId: "index",
    sectionId: "hero",
    files: { owned: ["src/components/sections/hero/**"], readOnly: ["prototype/**"] },
    acceptance: ["hero"],
    behaviors: [],
    skills: [],
    dependsOn: [],
    status: "in_progress",
  };
}

describe("writeTaskBrief", () => {
  it("exposes the read-only prototype paths to the builder", async () => {
    const normalized = normalizePageSpec(single);
    if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));

    const worktree = await mkdtemp(join(tmpdir(), "task-brief-"));

    try {
      const path = await writeTaskBrief(worktree, {
        runId: "run-id",
        task: task(),
        pageSpec: normalized.data,
        designManifestPath: ".workflow/design-manifests/index.json",
      });
      const brief = JSON.parse(await readFile(path, "utf8")) as {
        prototype?: Record<string, string>;
        files: { readOnly: string[] };
      };

      expect(brief.prototype).toMatchObject({
        root: "prototype",
        entry: "prototype/index.html",
        copy: "prototype/copy.json",
        assets: "prototype/assets/**",
      });
      expect(brief.files.readOnly).toContain("prototype/**");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("passes the manifest texts for the task section to the brief", async () => {
    const normalized = normalizePageSpec(single);
    if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));

    const worktree = await mkdtemp(join(tmpdir(), "task-brief-texts-"));

    try {
      await mkdir(join(worktree, ".workflow", "design-manifests"), {
        recursive: true,
      });
      await writeFile(
        join(worktree, ".workflow", "design-manifests", "index.json"),
        JSON.stringify({
          version: 1,
          generatedAt: "2026-01-01T00:00:00.000Z",
          prototypeHash: "sha256:test",
          viewports: [
            {
              name: "desktop",
              width: 1440,
              height: 1024,
              deviceScaleFactor: 1,
              isMobile: false,
            },
          ],
          sections: [
            {
              id: "hero",
              selector: '[data-section="hero"]',
              texts: {
                desktop: [{ text: "Ship faster", tag: "h1", role: "heading" }],
              },
            },
          ],
        }),
      );

      const path = await writeTaskBrief(worktree, {
        runId: "run-id",
        task: task(),
        pageSpec: normalized.data,
        designManifestPath: ".workflow/design-manifests/index.json",
      });
      const brief = JSON.parse(await readFile(path, "utf8")) as {
        taskTexts?: Record<string, string[]>;
        designManifest?: { section?: { id?: string }; viewports?: Array<{ name: string }> };
      };

      expect(brief.taskTexts).toEqual({ desktop: ["Ship faster"] });
      expect(brief.designManifest?.section?.id).toBe("hero");
      expect(brief.designManifest?.viewports?.map((viewport) => viewport.name)).toEqual([
        "desktop",
      ]);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("passes every project rule to the task brief", async () => {
    const normalized = normalizePageSpec(single);
    if (!normalized.success) throw new Error(JSON.stringify(normalized.errors));

    const worktree = await mkdtemp(join(tmpdir(), "task-brief-rules-"));

    try {
      const pageSpec = {
        ...normalized.data,
        rules: ["Never link fake contact details.", "Keep the video lightweight."],
      };
      const path = await writeTaskBrief(worktree, {
        runId: "run-id",
        task: task(),
        pageSpec,
      });
      const brief = JSON.parse(await readFile(path, "utf8")) as {
        projectRules?: string[];
        projectRulesInstruction?: string;
      };

      expect(brief.projectRules).toEqual([
        "Never link fake contact details.",
        "Keep the video lightweight.",
      ]);
      expect(brief.projectRulesInstruction).toContain("mandatory");
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

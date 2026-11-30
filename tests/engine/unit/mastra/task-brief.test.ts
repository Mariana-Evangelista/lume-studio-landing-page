import { mkdtemp, readFile, rm } from "node:fs/promises";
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

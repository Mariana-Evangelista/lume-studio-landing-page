import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { WorkflowTask } from "../../../../src/engine/schemas";
import { writeAuditorHandoff } from "../../../../src/mastra/workflows/tasks";

function auditTask(agent: WorkflowTask["agent"], id: string): WorkflowTask {
  return {
    id,
    title: "Audit",
    description: "Audit the build.",
    agent,
    pageId: "index",
    sectionId: "global",
    files: { owned: [".workflow/seo-report.json"], readOnly: [] },
    acceptance: ["Audit report exists."],
    behaviors: [],
    skills: [],
    dependsOn: [],
    status: "in_progress",
  };
}

describe("writeAuditorHandoff", () => {
  it("derives the handoff from the auditor report", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-"));
    try {
      const task = auditTask("seo-auditor", "06-seo-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(join(worktree, ".workflow", "seo-report.json"), "[]");

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(true);
      const handoff = JSON.parse(
        await readFile(join(worktree, ".workflow", "handoff.json"), "utf8"),
      ) as { status: string; filesChanged: string[]; missingSpec: string[] };
      expect(handoff.status).toBe("done");
      expect(handoff.filesChanged).toEqual([".workflow/seo-report.json"]);
      expect(handoff.missingSpec).toEqual([]);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("fails when the auditor did not write a report", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-missing-"));
    try {
      const result = await writeAuditorHandoff(
        worktree,
        auditTask("cro-auditor", "08-cro-review"),
      );

      expect(result.success).toBe(false);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });
});

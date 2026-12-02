import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyLatestAuditReports } from "../../../src/engine/worktree/audit-reports";
import type { TaskRun } from "../../../src/engine/types/task-run";

const CHANGE_ID = "add-acme-landing";

function taskRun(overrides: Partial<TaskRun>): TaskRun {
  return {
    runId: "run-1",
    projectId: "project",
    changeId: CHANGE_ID,
    taskId: "18-seo-audit",
    taskTitle: "SEO audit",
    taskDescription: "Audit SEO.",
    sectionId: "global",
    branch: "lp/acme/18-seo-audit",
    worktreePath: "C:/missing-worktree",
    baseRef: "origin/main",
    status: "completed",
    attempts: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("copyLatestAuditReports", () => {
  it("copies the newest available reports into the remediation worktree", async () => {
    const root = await mkdtemp(join(tmpdir(), "audit-reports-"));
    try {
      const artifactsDir = join(root, "artifacts");
      const targetWorktree = join(root, "target");
      const reportPath = join(artifactsDir, "run-1", ".workflow", "seo-report.json");
      const qaReportPath = join(artifactsDir, "run-2", ".workflow", "qa-report.json");
      await mkdir(join(artifactsDir, "run-1", ".workflow"), { recursive: true });
      await mkdir(join(artifactsDir, "run-2", ".workflow"), { recursive: true });
      await writeFile(
        reportPath,
        JSON.stringify({ status: "clean", summary: "No findings.", findings: [] }),
      );
      await writeFile(
        qaReportPath,
        JSON.stringify({
          status: "fail",
          summary: "One product finding.",
          checks: [
            { name: "route-coverage", status: "pass", evidence: "All routes passed." },
            { name: "visual-coverage", status: "pass", evidence: "All viewports captured." },
            { name: "accessibility", status: "fail", evidence: "Label is static." },
          ],
          failures: [
            {
              selector: "[data-hero-video-control]",
              viewport: "all",
              expected: "Play film",
              actual: "Pause film",
            },
          ],
        }),
      );

      const repo = {
        list: () => [
          taskRun({ runId: "run-1", taskId: "18-seo-audit" }),
          taskRun({ runId: "run-2", taskId: "19-qa-audit" }),
        ],
      };

      const result = await copyLatestAuditReports({
        repo,
        changeId: CHANGE_ID,
        targetWorktree,
        artifactsDir,
      });

      expect(result.copied).toContain(".workflow/seo-report.json");
      expect(result.copied).toContain(".workflow/qa-report.json");
      expect(result.missing).toContain(".workflow/architecture-report.json");
      expect(result.missing).toContain(".workflow/cro-report.json");
      await expect(
        readFile(join(targetWorktree, ".workflow", "seo-report.json"), "utf8"),
      ).resolves.toContain("No findings.");
      await expect(
        readFile(join(targetWorktree, ".workflow", "qa-report.json"), "utf8"),
      ).resolves.toContain("One product finding.");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

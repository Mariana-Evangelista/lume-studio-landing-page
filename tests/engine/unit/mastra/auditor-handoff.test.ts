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
      await writeFile(
        join(worktree, ".workflow", "seo-report.json"),
        JSON.stringify({ status: "clean", summary: "No findings.", findings: [] }),
      );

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
        auditTask("cro-auditor", "08-cro-audit"),
      );

      expect(result.success).toBe(false);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("accepts a clean architecture report", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-architecture-"));
    try {
      const task = auditTask("architecture-reviewer", "07-architecture-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "architecture-report.json"),
        JSON.stringify({ status: "clean", summary: "No findings.", findings: [] }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(true);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("blocks the workflow when the architecture report has an error", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-architecture-error-"));
    try {
      const task = auditTask("architecture-reviewer", "07-architecture-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "architecture-report.json"),
        JSON.stringify({
          status: "changes-required",
          summary: "Duplicate CTA markup.",
          findings: [
            {
              severity: "error",
              rule: "cta-reuse",
              file: "src/components/sections/hero/index.astro",
              line: 42,
              evidence: "Inline CTA link duplicates CtaLink.",
              recommendation: "Use CtaLink with the solid variant.",
              risk: "medium",
            },
          ],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/Architecture review blocked the workflow/);
        expect(result.error).toMatch(/cta-reuse/);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("rejects an invalid architecture report", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-architecture-invalid-"));
    try {
      const task = auditTask("architecture-reviewer", "07-architecture-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(join(worktree, ".workflow", "architecture-report.json"), "{}");

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("blocks the workflow when an SEO report has an error finding", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-seo-error-"));
    try {
      const task = auditTask("seo-auditor", "08-seo-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "seo-report.json"),
        JSON.stringify({
          status: "changes-required",
          summary: "Canonical missing.",
          findings: [
            {
              path: "/",
              code: "canonical",
              message: "Canonical URL is missing.",
              severity: "error",
            },
          ],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/seo-report\.json blocked the workflow/);
        expect(result.error).toMatch(/canonical/);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("rejects an SEO report without a findings array", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-seo-invalid-"));
    try {
      const task = auditTask("seo-auditor", "08-seo-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(join(worktree, ".workflow", "seo-report.json"), "[]");

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("blocks the workflow when a QA report has failures", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-qa-failure-"));
    try {
      const task = auditTask("qa-reviewer", "09-qa-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "qa-report.json"),
        JSON.stringify({
          status: "fail",
          summary: "Heading clipped.",
          checks: [
            { name: "route-coverage", status: "pass", evidence: "All routes passed." },
            { name: "visual-coverage", status: "pass", evidence: "All viewports captured." },
            { name: "accessibility", status: "pass", evidence: "No accessibility violations." },
          ],
          failures: [
            {
              selector: "h1",
              viewport: "mobile",
              expected: "Visible heading",
              actual: "Heading clipped",
            },
          ],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/qa-report\.json blocked the workflow/);
        expect(result.error).toMatch(/h1/);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("accepts a complete QA report with all checks passing", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-qa-clean-"));
    try {
      const task = auditTask("qa-reviewer", "09-qa-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "qa-report.json"),
        JSON.stringify({
          status: "pass",
          summary: "All QA checks pass.",
          checks: [
            { name: "route-coverage", status: "pass", evidence: "All routes passed." },
            { name: "visual-coverage", status: "pass", evidence: "All viewports captured." },
            { name: "accessibility", status: "pass", evidence: "No accessibility violations." },
          ],
          failures: [],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(true);
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("rejects a placeholder QA report", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-qa-placeholder-"));
    try {
      const task = auditTask("qa-reviewer", "09-qa-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "qa-report.json"),
        JSON.stringify({
          status: "pass",
          summary: "Audit in progress.",
          checks: [
            { name: "route-coverage", status: "pass", evidence: "All routes passed." },
            { name: "visual-coverage", status: "pass", evidence: "All viewports captured." },
            { name: "accessibility", status: "pass", evidence: "No accessibility violations." },
          ],
          failures: [],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/placeholder/i);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("rejects a passing QA report without checks", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-qa-no-checks-"));
    try {
      const task = auditTask("qa-reviewer", "09-qa-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "qa-report.json"),
        JSON.stringify({ status: "pass", summary: "No failures.", failures: [] }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/checks/);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("rejects a passing QA report with failed or skipped checks", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-qa-bad-checks-"));
    try {
      const task = auditTask("qa-reviewer", "09-qa-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "qa-report.json"),
        JSON.stringify({
          status: "pass",
          summary: "No failures.",
          checks: [
            { name: "route-coverage", status: "pass", evidence: "All routes passed." },
            { name: "visual-coverage", status: "fail", evidence: "Mobile screenshots missing." },
            { name: "accessibility", status: "skipped", evidence: "Playwright was unavailable." },
          ],
          failures: [],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/every check to pass/);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("rejects a failing QA report without a failure or failed check", async () => {
    const worktree = await mkdtemp(join(tmpdir(), "auditor-handoff-qa-no-evidence-"));
    try {
      const task = auditTask("qa-reviewer", "09-qa-audit");
      await mkdir(join(worktree, ".workflow"), { recursive: true });
      await writeFile(
        join(worktree, ".workflow", "qa-report.json"),
        JSON.stringify({
          status: "fail",
          summary: "QA failed.",
          checks: [
            { name: "route-coverage", status: "pass", evidence: "All routes passed." },
            { name: "visual-coverage", status: "pass", evidence: "All viewports captured." },
            { name: "accessibility", status: "pass", evidence: "No accessibility violations." },
          ],
          failures: [],
        }),
      );

      const result = await writeAuditorHandoff(worktree, task);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toMatch(/at least one failure or failed check/);
      }
    } finally {
      await rm(worktree, { recursive: true, force: true });
    }
  });

  it("blocks the workflow for a P0 CRO issue and allows advisory issues", async () => {
    const blocker = await mkdtemp(join(tmpdir(), "auditor-handoff-cro-blocker-"));
    const advisory = await mkdtemp(join(tmpdir(), "auditor-handoff-cro-advisory-"));
    try {
      const task = auditTask("cro-auditor", "10-cro-audit");

      await mkdir(join(blocker, ".workflow"), { recursive: true });
      await writeFile(
        join(blocker, ".workflow", "cro-report.json"),
        JSON.stringify({
          status: "clean",
          summary: "One blocker.",
          issues: [
            {
              priority: "P0",
              section: "hero",
              issue: "No visible CTA.",
              recommendation: "Add a CTA.",
              expectedImpact: "Higher conversion.",
            },
          ],
        }),
      );

      await mkdir(join(advisory, ".workflow"), { recursive: true });
      await writeFile(
        join(advisory, ".workflow", "cro-report.json"),
        JSON.stringify({
          status: "clean",
          summary: "Advisory only.",
          issues: [
            {
              priority: "P2",
              section: "features",
              issue: "Copy could be shorter.",
              recommendation: "Tighten the copy.",
              expectedImpact: "Better scanning.",
              severity: "warning",
            },
          ],
        }),
      );

      const blocked = await writeAuditorHandoff(blocker, task);
      const allowed = await writeAuditorHandoff(advisory, task);

      expect(blocked.success).toBe(false);
      expect(allowed.success).toBe(true);
    } finally {
      await rm(blocker, { recursive: true, force: true });
      await rm(advisory, { recursive: true, force: true });
    }
  });
});

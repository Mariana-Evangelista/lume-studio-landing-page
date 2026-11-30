import { existsSync } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { AUDITOR_REPORT_PATHS } from "../planner/task-scope";
import type { TaskRunRepository } from "../persistence/task-run-repository";

export type AuditReportCopyResult = {
  copied: string[];
  missing: string[];
};

type AuditReportSource = Pick<TaskRunRepository, "list">;

type CopyAuditReportsInput = {
  repo: AuditReportSource;
  changeId: string;
  targetWorktree: string;
  artifactsDir?: string;
};

export async function copyLatestAuditReports({
  repo,
  changeId,
  targetWorktree,
  artifactsDir = "data/artifacts",
}: CopyAuditReportsInput): Promise<AuditReportCopyResult> {
  const auditRuns = repo
    .list(200)
    .filter((run) => run.changeId === changeId && run.taskId.endsWith("-audit"));

  const copied: string[] = [];
  const missing: string[] = [];

  for (const reportPath of Object.values(AUDITOR_REPORT_PATHS)) {
    const source = auditRuns
      .flatMap((run) => [
        join(artifactsDir, run.runId, reportPath),
        join(run.worktreePath, reportPath),
      ])
      .find(existsSync);

    if (!source) {
      missing.push(reportPath);
      continue;
    }

    const target = join(targetWorktree, reportPath);
    await mkdir(join(targetWorktree, ".workflow"), { recursive: true });
    await copyFile(source, target);
    copied.push(reportPath);
  }

  return { copied, missing };
}

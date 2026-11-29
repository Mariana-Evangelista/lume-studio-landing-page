import type { WorkflowAgentId } from "../schemas";

/**
 * Files the sanctioned materializers own. Agents may read them but never edit
 * them; regressions are caught before a worktree is created and by the final
 * protected-path check.
 */
export const GENERATED_OUTPUTS = [
  "src/styles/global.css",
  "src/config/site.ts",
  "src/static-data/pages.ts",
] as const;

export const AUDITOR_AGENTS = [
  "seo-auditor",
  "qa-reviewer",
  "cro-auditor",
  "architecture-reviewer",
] as const;

export type AuditorAgentId = (typeof AUDITOR_AGENTS)[number];

export const AUDITOR_REPORT_PATHS: Record<AuditorAgentId, string> = {
  "seo-auditor": ".workflow/seo-report.json",
  "qa-reviewer": ".workflow/qa-report.json",
  "cro-auditor": ".workflow/cro-report.json",
  "architecture-reviewer": ".workflow/architecture-report.json",
};

export function isAuditorAgent(agent: WorkflowAgentId): agent is AuditorAgentId {
  return (AUDITOR_AGENTS as readonly string[]).includes(agent);
}

export function auditorReportPath(agent: WorkflowAgentId): string | undefined {
  return isAuditorAgent(agent) ? AUDITOR_REPORT_PATHS[agent] : undefined;
}

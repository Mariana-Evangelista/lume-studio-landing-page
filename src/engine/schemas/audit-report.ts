import { z } from "zod";

const BLOCKING_STATUSES = new Set([
  "changes-required",
  "failed",
  "blocked",
  "error",
  "critical",
]);

const BLOCKING_SEVERITIES = new Set(["error", "critical", "blocker"]);

const SeveritySchema = z.string().min(1).optional();

const SeoFindingSchema = z
  .object({
    path: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    message: z.string().min(1).optional(),
    severity: SeveritySchema,
    blocking: z.boolean().optional(),
  })
  .passthrough()
  .refine((finding) => Boolean(finding.message ?? finding.code ?? finding.path), {
    message: "Each SEO finding needs a message, code or path.",
  });

const QaFailureSchema = z
  .object({
    selector: z.string().min(1).optional(),
    viewport: z.string().min(1).optional(),
    expected: z.string().min(1).optional(),
    actual: z.string().min(1).optional(),
    message: z.string().min(1).optional(),
    severity: SeveritySchema,
    blocking: z.boolean().optional(),
  })
  .passthrough()
  .refine(
    (failure) => Boolean(failure.message ?? failure.actual ?? failure.selector ?? failure.viewport),
    { message: "Each QA failure needs a message, actual result, selector or viewport." },
  );

const CroIssueSchema = z
  .object({
    priority: z.union([z.string().min(1), z.number()]).optional(),
    section: z.string().min(1).optional(),
    issue: z.string().min(1).optional(),
    recommendation: z.string().min(1).optional(),
    expectedImpact: z.string().min(1).optional(),
    severity: SeveritySchema,
    blocking: z.boolean().optional(),
  })
  .passthrough()
  .refine((issue) => Boolean(issue.issue ?? issue.recommendation ?? issue.section), {
    message: "Each CRO issue needs an issue, recommendation or section.",
  });

export const SeoAuditReportSchema = z
  .object({
    status: z.string().min(1).optional(),
    summary: z.string().min(1).optional(),
    findings: z.array(SeoFindingSchema),
  })
  .passthrough();

export const QaAuditReportSchema = z
  .object({
    status: z.string().min(1).optional(),
    summary: z.string().min(1).optional(),
    failures: z.array(QaFailureSchema),
    artifacts: z.array(z.string().min(1)).optional(),
  })
  .passthrough();

export const CroAuditReportSchema = z
  .object({
    status: z.string().min(1).optional(),
    summary: z.string().min(1).optional(),
    issues: z.array(CroIssueSchema),
  })
  .passthrough();

export type AuditReportAgent = "seo-auditor" | "qa-reviewer" | "cro-auditor";

export type AuditReportValidation =
  | { success: true; blockers: string[] }
  | { success: false; error: string };

function isBlockingStatus(status: string | undefined): boolean {
  return Boolean(status && BLOCKING_STATUSES.has(status.toLowerCase()));
}

function isBlockingSeverity(severity: string | undefined): boolean {
  return Boolean(severity && BLOCKING_SEVERITIES.has(severity.toLowerCase()));
}

function isBlockingPriority(priority: string | number | undefined): boolean {
  if (priority === undefined) {
    return false;
  }

  const normalized = String(priority).toLowerCase();
  return normalized === "p0" || normalized.includes("critical");
}

function describeFinding(finding: { code?: string; message?: string; path?: string }): string {
  return [finding.code, finding.message, finding.path].filter(Boolean).join(": ");
}

function describeFailure(failure: {
  selector?: string;
  message?: string;
  actual?: string;
  viewport?: string;
}): string {
  return [failure.selector, failure.message, failure.actual, failure.viewport]
    .filter(Boolean)
    .join(": ");
}

function describeIssue(issue: {
  priority?: string | number;
  issue?: string;
  recommendation?: string;
  section?: string;
}): string {
  return [issue.priority, issue.section, issue.issue, issue.recommendation]
    .filter(Boolean)
    .join(": ");
}

function validateSeoReport(report: z.infer<typeof SeoAuditReportSchema>): string[] {
  const blockers: string[] = [];

  if (isBlockingStatus(report.status)) {
    blockers.push(`status is ${report.status}`);
  }

  for (const finding of report.findings) {
    if (
      finding.blocking === true ||
      isBlockingSeverity(finding.severity) ||
      isBlockingStatus(finding.severity)
    ) {
      blockers.push(describeFinding(finding));
    }
  }

  return blockers;
}

function validateQaReport(report: z.infer<typeof QaAuditReportSchema>): string[] {
  const blockers: string[] = [];

  if (isBlockingStatus(report.status)) {
    blockers.push(`status is ${report.status}`);
  }

  for (const failure of report.failures) {
    if (failure.blocking !== false) {
      blockers.push(describeFailure(failure));
    }
  }

  return blockers;
}

function validateCroReport(report: z.infer<typeof CroAuditReportSchema>): string[] {
  const blockers: string[] = [];

  if (isBlockingStatus(report.status)) {
    blockers.push(`status is ${report.status}`);
  }

  for (const issue of report.issues) {
    if (
      issue.blocking === true ||
      isBlockingSeverity(issue.severity) ||
      isBlockingPriority(issue.priority)
    ) {
      blockers.push(describeIssue(issue));
    }
  }

  return blockers;
}

export function validateAuditReport(
  agent: AuditReportAgent,
  rawReport: string,
): AuditReportValidation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawReport);
  } catch (error) {
    return {
      success: false,
      error: `is invalid JSON: ${(error as Error).message}`,
    };
  }

  if (agent === "seo-auditor") {
    const report = SeoAuditReportSchema.safeParse(parsed);
    if (!report.success) {
      return {
        success: false,
        error: `is invalid: ${report.error.issues.map((issue) => issue.message).join("; ")}`,
      };
    }
    return { success: true, blockers: validateSeoReport(report.data) };
  }

  if (agent === "qa-reviewer") {
    const report = QaAuditReportSchema.safeParse(parsed);
    if (!report.success) {
      return {
        success: false,
        error: `is invalid: ${report.error.issues.map((issue) => issue.message).join("; ")}`,
      };
    }
    return { success: true, blockers: validateQaReport(report.data) };
  }

  const report = CroAuditReportSchema.safeParse(parsed);
  if (!report.success) {
    return {
      success: false,
      error: `is invalid: ${report.error.issues.map((issue) => issue.message).join("; ")}`,
    };
  }
  return { success: true, blockers: validateCroReport(report.data) };
}

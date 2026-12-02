import { z } from "zod";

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

const QaCheckSchema = z
  .object({
    name: z.string().min(1),
    status: z.enum(["pass", "fail", "skipped"]),
    evidence: z.string().min(1),
  })
  .passthrough();

const REQUIRED_QA_CHECKS = ["route-coverage", "visual-coverage", "accessibility"] as const;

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
    status: z.enum(["pass", "fail"]),
    summary: z.string().min(1),
    checks: z.array(QaCheckSchema),
    failures: z.array(QaFailureSchema),
    artifacts: z.array(z.string().min(1)).optional(),
  })
  .passthrough()
  .superRefine((report, ctx) => {
    const checkNames = new Set(report.checks.map((check) => check.name.toLowerCase()));
    for (const required of REQUIRED_QA_CHECKS) {
      if (!checkNames.has(required)) {
        ctx.addIssue({
          code: "custom",
          path: ["checks"],
          message: `QA report is missing the required "${required}" check.`,
        });
      }
    }

    const unfinishedChecks = report.checks.filter((check) => check.status !== "pass");
    if (report.status === "pass") {
      if (report.failures.length > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["status"],
          message: "A passing QA report cannot contain failures.",
        });
      }
      if (unfinishedChecks.length > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["status"],
          message: `A passing QA report requires every check to pass; found ${unfinishedChecks
            .map((check) => `${check.name} (${check.status})`)
            .join(", ")}.`,
        });
      }
    } else if (
      report.failures.length === 0 &&
      !report.checks.some((check) => check.status === "fail")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "A failing QA report requires at least one failure or failed check.",
      });
    }
  });

export const CroAuditReportSchema = z
  .object({
    status: z.string().min(1).optional(),
    summary: z.string().min(1).optional(),
    issues: z.array(CroIssueSchema),
  })
  .passthrough();

export type AuditReportAgent = "seo-auditor" | "qa-reviewer" | "cro-auditor";

export type AuditReportValidation =
  | { success: true }
  | {
      success: false;
      error: string;
    };

const PLACEHOLDER_SUMMARY = /audit in progress|\bpending\b|\btodo\b|\btbd\b/i;

function summaryOf(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }

  const summary = (value as { summary?: unknown }).summary;
  return typeof summary === "string" ? summary : undefined;
}

export function placeholderSummaryError(value: unknown): string | undefined {
  const summary = summaryOf(value);
  if (summary && PLACEHOLDER_SUMMARY.test(summary)) {
    return "is invalid: the summary cannot be a placeholder; write the confirmed audit result.";
  }

  return undefined;
}

function schemaError(error: z.ZodError): string {
  return `is invalid: ${error.issues
    .map((issue) => `${issue.path.join(".") || "report"}: ${issue.message}`)
    .join("; ")}`;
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

  const placeholder = placeholderSummaryError(parsed);
  if (placeholder) {
    return { success: false, error: placeholder };
  }

  if (agent === "seo-auditor") {
    const report = SeoAuditReportSchema.safeParse(parsed);
    return report.success ? { success: true } : { success: false, error: schemaError(report.error) };
  }

  if (agent === "qa-reviewer") {
    const report = QaAuditReportSchema.safeParse(parsed);
    return report.success ? { success: true } : { success: false, error: schemaError(report.error) };
  }

  const report = CroAuditReportSchema.safeParse(parsed);
  return report.success ? { success: true } : { success: false, error: schemaError(report.error) };
}

import { z } from "zod";

export const ArchitectureFindingSchema = z.object({
  severity: z.enum(["error", "warning"]),
  rule: z.string().min(1),
  file: z.string().min(1),
  line: z.number().int().positive().optional(),
  evidence: z.string().min(1),
  recommendation: z.string().min(1),
  risk: z.enum(["low", "medium", "high"]),
});

export const ArchitectureReportSchema = z.object({
  status: z.enum(["clean", "changes-required"]),
  summary: z.string().min(1),
  findings: z.array(ArchitectureFindingSchema).default([]),
});

export type ArchitectureFinding = z.infer<typeof ArchitectureFindingSchema>;
export type ArchitectureReport = z.infer<typeof ArchitectureReportSchema>;

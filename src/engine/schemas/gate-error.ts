import { z } from "zod";
import { FailureSourceSchema } from "../failures/failure";

export const GateErrorDiagnosticsSchema = z.object({
  cause: z.string().optional(),
  stack: z.string().optional(),
  code: z.union([z.string(), z.number()]).optional(),
  rpcMethod: z.string().optional(),
  attempts: z.number().int().positive().optional(),
  timeoutMs: z.number().int().positive().optional(),
  agentId: z.string().optional(),
  timedOut: z.boolean().optional(),
  retryable: z.boolean().optional(),
  stderr: z.string().optional(),
});

export type GateErrorDiagnostics = z.infer<typeof GateErrorDiagnosticsSchema>;

export const GateErrorSchema = z.object({
  gate: z.string().min(1),
  command: z.string().min(1).optional(),
  exitCode: z.number().int().optional(),
  summary: z.string().min(1),
  artifacts: z.array(z.string().min(1)).default([]),
  stdout: z.string().optional(),
  stderr: z.string().optional(),
  diagnostics: GateErrorDiagnosticsSchema.optional(),
  source: FailureSourceSchema.default("code"),
  attempt: z.number().int().positive().optional(),
  recordedAt: z.iso.datetime().optional(),
});

export type GateError = z.infer<typeof GateErrorSchema>;

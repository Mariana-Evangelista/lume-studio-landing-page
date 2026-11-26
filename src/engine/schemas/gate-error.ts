import { z } from "zod";
import { FailureSourceSchema } from "../failures/failure";

export const GateErrorSchema = z.object({
  gate: z.string().min(1),
  command: z.string().min(1).optional(),
  exitCode: z.number().int().optional(),
  summary: z.string().min(1),
  artifacts: z.array(z.string().min(1)).default([]),
  stdout: z.string().optional(),
  stderr: z.string().optional(),
  source: FailureSourceSchema.default("code"),
  attempt: z.number().int().positive().optional(),
  recordedAt: z.iso.datetime().optional(),
});

export type GateError = z.infer<typeof GateErrorSchema>;

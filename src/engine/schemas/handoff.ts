import { z } from "zod";

export const HandoffVerificationSchema = z.object({
  command: z.string().min(1),
  exitCode: z.number().int(),
  output: z.string().optional(),
});

export const HandoffSchema = z.object({
  taskId: z.string().min(1),
  status: z.enum(["done", "blocked"]),
  filesChanged: z.array(z.string().min(1)).default([]),
  verification: z.array(HandoffVerificationSchema).default([]),
  deviations: z.array(z.string()).default([]),
  missingSpec: z.array(z.string()).default([]),
  notes: z.string().optional(),
});

export type HandoffVerification = z.infer<typeof HandoffVerificationSchema>;
export type Handoff = z.infer<typeof HandoffSchema>;

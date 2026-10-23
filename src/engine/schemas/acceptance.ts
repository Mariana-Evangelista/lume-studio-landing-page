import { z } from "zod";

export const AcceptanceSchema = z.object({
  routes: z.array(z.string()).min(1, "acceptance.routes must have at least one route"),
  requiredSelectors: z.array(z.string()).default([]),
  visualTolerance: z.number().min(0).max(1).default(0.1),
  maxRepairAttempts: z.number().int().min(0).max(5).default(3),
});

export type Acceptance = z.infer<typeof AcceptanceSchema>;
import { z } from "zod";

export const BehaviorSchema = z.object({
  id: z.string().min(1),
  precondition: z.string().optional(),
  trigger: z.enum(["click", "submit", "scroll", "hover", "load", "timer", "visible"]),
  target: z.string().min(1),
  action: z.string().min(1),
  expectedResult: z.string().min(1),
  accessibilityAssertion: z.string().optional(),
  analyticsEvent: z.string().optional(),
});

export type Behavior = z.infer<typeof BehaviorSchema>;
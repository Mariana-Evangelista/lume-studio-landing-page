import { AcpAgent } from "@mastra/acp";
import { z } from "zod";

export const visualTreeSchema = z.object({
  viewport: z.object({ width: z.number(), height: z.number() }),
  sections: z.array(
    z.object({
      id: z.string(),
      layout: z.enum(["single-column", "two-column", "grid", "stack"]),
      elements: z.array(z.string()).min(1),
      constraints: z.array(z.string()).default([]),
    }),
  ).min(1),
  constraints: z.array(z.string()).default([]),
});

export type VisualTree = z.infer<typeof visualTreeSchema>;

export function createVisualAnalyzer(): AcpAgent {
  return new AcpAgent({
    id: "visual-analyzer",
    name: "Visual Analyzer",
    description: "Analyzes a landing page screenshot and returns a VisualTree JSON.",
    command: "cmd.exe", 
    args: ["/c", "opencode", "acp"],
    cwd: process.cwd(),
    persistSession: false,
  });
  
}
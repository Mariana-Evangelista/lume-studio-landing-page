import { createStep } from "@mastra/core/workflows";
import { z } from "zod";

export function createDelayStep<T extends z.ZodTypeAny>(
  ms: number,
  schema: T
) {
  return createStep({
    id: `delay-${ms}`,
    inputSchema: schema,
    outputSchema: schema,
    execute: async ({ inputData }) => {
      console.warn(`⏳ [delay] Waiting ${ms}ms to avoid rate limit...`);
      await new Promise((resolve) => setTimeout(resolve, ms));
      return inputData;
    },
  });
}
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { validatePageSpecV2 } from "../../../engine/validators/page-spec-v2";

export const validateSpecStep = createStep({
  id: "validate-spec",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
  }),
  retries: 0,
  execute: async ({ inputData }) => {
    const result = validatePageSpecV2(inputData.pageSpec);
    if (!result.success) {
      throw new Error(
        `PageSpec invalid: ${result.errors.map((e) => `[${e.path}] ${e.message}`).join("; ")}`,
      );
    }
    return {
      runId: inputData.runId,
      pageSpec: result.data,
      projectId: result.data.project.id,
    };
  },
});
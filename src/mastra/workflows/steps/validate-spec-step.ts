import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { validatePageSpec } from "../../../engine/validators/page-spec";

export const validateSpecStep = createStep({
  id: "validate-spec",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
  }),
  retries: 0,
  execute: async ({ inputData }) => {
    const result = validatePageSpec(inputData.pageSpec);
    if (!result.success) {
      throw new Error(
        `PageSpec invalid: ${result.errors.map((e) => `[${e.path}] ${e.message}`).join("; ")}`,
      );
    }
    return {
      runId: inputData.runId,
      pageSpec: result.data,
      projectId: result.data.project.id,
      changeId: inputData.changeId,
      taskId: inputData.taskId,
    };
  },
});
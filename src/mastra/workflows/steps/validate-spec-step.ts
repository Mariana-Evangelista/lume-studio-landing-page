import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { EngineFailureError } from "../../../engine/failures/failure";
import { checkPrototypeInputs } from "../../../engine/preflight/prototype-preflight";
import { validatePageSpecV2 } from "../../../engine/validators/page-spec-v2";
import { validateSpecAssets } from "../../../engine/validators/spec-assets";
import { validateSpecContent } from "../../../engine/validators/spec-content";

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
      throw new EngineFailureError({
        gate: "page-spec",
        summary: `PageSpec invalid: ${result.errors
          .map((e) => `[${e.path}] ${e.message}`)
          .join("; ")}`,
      });
    }

    const contentIssues = validateSpecContent(result.data);
    if (contentIssues.length > 0) {
      throw new EngineFailureError({
        gate: "page-spec",
        summary: [
          "PageSpec content is incomplete before the worktree is created:",
          ...contentIssues.map((issue) => `[${issue.path}] ${issue.message}`),
        ].join("\n"),
      });
    }

    const assetIssues = validateSpecAssets(result.data);
    const prototype = checkPrototypeInputs(result.data, process.cwd());
    const specIssues = [
      ...assetIssues.map((issue) => `[${issue.path}] ${issue.message} (${issue.code})`),
      ...prototype.errors.map((error) => `[${error.code}] ${error.message}`),
    ];

    if (specIssues.length > 0) {
      throw new EngineFailureError({
        gate: "page-spec",
        summary: [
          "PageSpec assets or prototype inputs are incomplete before the worktree is created:",
          ...specIssues,
        ].join("\n"),
      });
    }

    return {
      runId: inputData.runId,
      pageSpec: result.data,
      projectId: result.data.project.id,
    };
  },
});

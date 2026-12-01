import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { EngineFailureError } from "../../../engine/failures/failure";
import { normalizePageSpec } from "../../../engine/normalizers/page-spec-v2";
import type { PageSpecV2 } from "../../../engine/schemas";
import {
  generateDesignManifests,
  type GenerateDesignManifestsOptions,
} from "./design-manifest-plan";

const inputSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
});

type DesignManifestInput = z.infer<typeof inputSchema>;

/**
 * Normalizes the spec and generates the design manifests. Exported so tests can
 * exercise the step without the Mastra runtime.
 */
export async function runDesignManifestStep(
  inputData: DesignManifestInput,
  options: GenerateDesignManifestsOptions = {},
): Promise<DesignManifestInput & { pageSpec: PageSpecV2 }> {
  const normalized = normalizePageSpec(inputData.pageSpec);
  if (!normalized.success) {
    const details = normalized.errors.map((error) => `[${error.path}] ${error.message}`).join("\n");
    throw new EngineFailureError({
      gate: "page-spec",
      summary: `PageSpec invalid while preparing the design manifest:\n${details}`,
    });
  }

  const pageSpec = normalized.data;
  if (pageSpec.designReference.type !== "prototype") {
    return { ...inputData, pageSpec };
  }

  try {
    const result = await generateDesignManifests(pageSpec, options);
    for (const warning of result.warnings) {
      console.warn(`⚠️ [design-manifest] ${warning}`);
    }
    console.warn(
      result.reused
        ? `♻️ [design-manifest] Reusing ${result.targets.length} cached page manifest(s); the prototype is unchanged.`
        : `🗂️ [design-manifest] Wrote ${result.targets.length} page manifest(s) to .workflow/design-manifests.`,
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new EngineFailureError({
      gate: "design-manifest",
      summary: `Design manifest failed:\n${message}`.trim(),
      cause: error,
    });
  }

  return { ...inputData, pageSpec };
}

export const designManifestStep = createStep({
  id: "design-manifest",
  inputSchema,
  outputSchema: inputSchema,
  retries: 0,
  execute: async ({ inputData }) => runDesignManifestStep(inputData),
});

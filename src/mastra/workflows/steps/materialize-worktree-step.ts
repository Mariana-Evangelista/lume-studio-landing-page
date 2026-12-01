import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { EngineFailureError } from "../../../engine/failures/failure";
import { getTaskRunRepository } from "../../../engine/registry";
import type { GateError } from "../../../engine/schemas";
import { prepareWorktreeInputs } from "../../../../scripts/design/materialize-worktree";
import { writeGateError } from "../tasks";
import { toGateError } from "./gate-utils";

const worktreeStateSchema = z.object({
  runId: z.string(),
  pageSpec: z.unknown(),
  projectId: z.string(),
  changeId: z.string(),
  taskId: z.string(),
  taskTitle: z.string(),
  taskDescription: z.string(),
  pageId: z.string().optional(),
  sectionId: z.string(),
  remainingTasks: z.number(),
  worktreePath: z.string(),
  branch: z.string(),
  baseRef: z.string(),
});

export const materializeWorktreeStep = createStep({
  id: "materialize-worktree",

  inputSchema: worktreeStateSchema,

  outputSchema: worktreeStateSchema,

  execute: async ({ inputData }) => {
    const worktreePath = inputData.worktreePath;

    try {
      const result = await prepareWorktreeInputs({
        worktreePath,
        pageSpec: inputData.pageSpec,
      });

      if (result.materialized) {
        console.warn(
          `🎨 [materialize-worktree] Materialized copy, pages, config, fonts and theme (${result.gaps.length} gap(s) closed).`,
        );
      } else {
        console.warn("✅ [materialize-worktree] Design inputs already match the PageSpec.");
      }

      if (result.regeneratedIcons) {
        console.warn("🖼️  [materialize-worktree] Regenerated the composed brand icons.");
      }

      if (result.committed) {
        console.warn("💾 [materialize-worktree] Committed the prepared design inputs.");
      }

      return inputData;
    } catch (error) {
      const failure =
        error instanceof EngineFailureError
          ? error
          : new EngineFailureError({
              gate: "materialize",
              summary: `Worktree design input preparation failed.\n${(error as Error).message}`,
              cause: error,
            });
      const gateError: GateError = toGateError({
        gate: failure.gate,
        command: failure.command,
        error: failure,
        source: "engine",
      });

      let history: GateError[] = [gateError];
      try {
        history = await writeGateError(worktreePath, gateError);
      } catch (writeError) {
        console.warn(
          `⚠️ [materialize-worktree] Could not write the materialize gate report: ${(writeError as Error).message}`,
        );
      }

      getTaskRunRepository().updateStatus(inputData.runId, "failed", {
        failureSource: "engine",
        failureHistory: history,
        lastError: failure.message,
      });

      throw failure;
    }
  },
});

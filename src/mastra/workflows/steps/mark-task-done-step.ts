import { createStep } from "@mastra/core/workflows";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

export const markTaskDoneStep = createStep({
  id: "mark-task-done",
  inputSchema: z.object({
    runId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    status: z.enum(["merged", "not-merged"]),
    commitSha: z.string().optional(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    status: z.enum(["completed", "not-merged", "failed"]),
    commitSha: z.string().optional(),
  }),
  execute: async ({ inputData }) => {
    if (inputData.status !== "merged") {
      return {
        runId: inputData.runId,
        status: "not-merged" as const,
        commitSha: inputData.commitSha,
      };
    }

    const tasksPath = join(
      process.cwd(),
      "openspec",
      "changes",
      inputData.changeId,
      "tasks.md"
    );

    const content = await readFile(tasksPath, "utf-8");
    const originalId = inputData.taskId.replace(/^task-/, "").replace(/-/g, ".");
    const escapedId = originalId.replace(/\./g, "\\.");

    const regex = new RegExp(`^-\\s+\\[\\s*\\]\\s+${escapedId}`, "m");
    const updatedContent = content.replace(regex, `- [x] ${originalId}`);

    if (updatedContent === content) {
      console.warn(`⚠️ [mark-task-done] Could not find "${inputData.taskId}" in tasks.md.`);
    } else {
      await writeFile(tasksPath, updatedContent, "utf-8");
      console.warn(`✅ [mark-task-done] Task ${inputData.taskId} marked as [x].`);
    }

    return {
      runId: inputData.runId,
      status: "completed" as const,
      commitSha: inputData.commitSha,
    };
  },
});
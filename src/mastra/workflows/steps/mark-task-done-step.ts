import { createStep } from "@mastra/core/workflows";
import { join } from "node:path";
import { z } from "zod";
import {
  persistAndPublishTaskState,
  readTasksFile,
  withTaskStatus,
  writeTasksFile,
  writeTasksMarkdown,
} from "../tasks";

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

    const changeDir = join(process.cwd(), "openspec", "changes", inputData.changeId);
    const tasks = await readTasksFile(changeDir);

    if (!tasks.tasks.some((task) => task.id === inputData.taskId)) {
      throw new Error(
        `Task "${inputData.taskId}" was not found in ${join(changeDir, "tasks.json")}.`,
      );
    }

    const updated = withTaskStatus(tasks, inputData.taskId, "done");
    await writeTasksFile(changeDir, updated);
    await writeTasksMarkdown(changeDir, updated);
    await persistAndPublishTaskState(
      process.cwd(),
      changeDir,
      `chore(workflow): mark ${inputData.taskId} done in ${inputData.changeId}`,
    );

    console.warn(`✅ [mark-task-done] Task ${inputData.taskId} marked as done.`);

    return {
      runId: inputData.runId,
      status: "completed" as const,
      commitSha: inputData.commitSha,
    };
  },
});

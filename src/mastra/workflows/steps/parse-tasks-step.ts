import { join } from "node:path";
import { createStep } from "@mastra/core/workflows";
import { z } from "zod";
import {
  nextTask,
  persistAndPublishTaskState,
  readTasksFile,
  withTaskStatus,
  writeTasksFile,
  writeTasksMarkdown,
} from "../tasks";

export const parseTasksStep = createStep({
  id: "parse-tasks",
  inputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
  }),
  outputSchema: z.object({
    runId: z.string(),
    pageSpec: z.unknown(),
    projectId: z.string(),
    changeId: z.string(),
    taskId: z.string(),
    taskTitle: z.string(),
    taskDescription: z.string(),
    pageId: z.string().optional(),
    sectionId: z.string(),
    remainingTasks: z.number().int().nonnegative(),
  }),
  execute: async ({ inputData }) => {
    const changeDir = join(process.cwd(), "openspec", "changes", inputData.changeId);
    const tasks = await readTasksFile(changeDir);
    const next = nextTask(tasks);

    if (!next) {
      throw new Error(`All tasks in ${inputData.changeId} are completed. Nothing left to do.`);
    }

    const updated = withTaskStatus(tasks, next.task.id, "in_progress");
    await writeTasksFile(changeDir, updated);
    await writeTasksMarkdown(changeDir, updated);
    await persistAndPublishTaskState(
      process.cwd(),
      changeDir,
      `chore(workflow): start ${next.task.id} in ${inputData.changeId}`,
    );

    console.warn(`📋 [parse-tasks] Next task: ${next.task.id} - ${next.task.title}`);

    return {
      ...inputData,
      taskId: next.task.id,
      taskTitle: next.task.title,
      taskDescription: next.task.description,
      pageId: next.task.pageId,
      sectionId: next.task.sectionId ?? "global",
      remainingTasks: updated.tasks.filter((task) => task.status !== "done").length,
    };
  },
});

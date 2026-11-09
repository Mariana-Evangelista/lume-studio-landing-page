import { createStep } from "@mastra/core/workflows";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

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
    remainingTasks: z.number(),
  }),
  execute: async ({ inputData }) => {
    const tasksPath = join(
      process.cwd(),
      "openspec",
      "changes",
      inputData.changeId,
      "tasks.md"
    );

    const content = await readFile(tasksPath, "utf-8");
    const lines = content.split("\n");

    let currentGroupTitle = "";
    let pendingTask: {
      taskId: string;
      taskTitle: string;
      taskDescription: string;
      pageId?: string;
      sectionId: string;
    } | null = null;

    let remainingTasks = 0;

    for (const line of lines) {
      const trimmed = line.trim();

      const groupMatch = trimmed.match(/^##\s+(\d+\.)\s+(?!- \[)/);
      if (groupMatch) {
        currentGroupTitle = trimmed.replace(/^##\s+/, "").trim();
        continue;
      }

      const taskMatch = trimmed.match(/^[-*]\s+\[\s*\]\s+(?:(\d+(?:\.\d+)*)[\s—–-]+)?(?:\[page:([^\]]+)\]\s+)?(?:\[section:([^\]]+)\]\s+)?(.+)$/);

      if (taskMatch) {
        remainingTasks++;

        if (!pendingTask) {
          const idPart = taskMatch[1];
          const pageId = taskMatch[2];
          const sectionId = taskMatch[3];
          const descPart = taskMatch[4];

          pendingTask = {
            taskId: idPart ? `task-${idPart.replace(/\./g, "-")}` : `task-${remainingTasks}`,
            taskTitle: currentGroupTitle || "General Tasks",
            taskDescription: descPart.trim(),
            pageId: pageId || undefined,
            sectionId: sectionId || "global",
          };
        }
      }
    }

    if (!pendingTask) {
      throw new Error(`All tasks in ${tasksPath} are completed [x]. Nothing left to do.`);
    }

    console.warn(`📋 [parse-tasks] Next task: ${pendingTask.taskId} (${remainingTasks} pending total)`);

    return {
      runId: inputData.runId,
      pageSpec: inputData.pageSpec,
      projectId: inputData.projectId,
      changeId: inputData.changeId,
      taskId: pendingTask.taskId,
      taskTitle: pendingTask.taskTitle,
      taskDescription: pendingTask.taskDescription,
      pageId: pendingTask.pageId,
      sectionId: pendingTask.sectionId,
      remainingTasks,
    };
  },
});
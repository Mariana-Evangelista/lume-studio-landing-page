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
  outputSchema: z.array(
    z.object({
      runId: z.string(),
      pageSpec: z.unknown(),
      projectId: z.string(),
      changeId: z.string(),
      taskId: z.string(),
      taskTitle: z.string(),
      taskDescription: z.string(),
    })
  ),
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
    const tasks: {
      runId: string;
      pageSpec: unknown;
      projectId: string;
      changeId: string;
      taskId: string;
      taskTitle: string;
      taskDescription: string;
    }[] = [];

    let currentTitle = "";

    for (const line of lines) {
      
      const groupMatch = line.match(/^##\s+(\d+)\.\s+(.+)$/);
      if (groupMatch) {
        currentTitle = groupMatch[2].trim();
        continue;
      }

     
      const taskMatch = line.match(/^-\s+\[\s*\]\s+(\d+(?:\.\d+)*)\s+(.+)$/);
      if (taskMatch) {
        tasks.push({
          runId: inputData.runId,
          pageSpec: inputData.pageSpec,
          projectId: inputData.projectId,
          changeId: inputData.changeId,
          taskId: `task-${taskMatch[1].replace(/\./g, "-")}`,
          taskTitle: currentTitle,
          taskDescription: taskMatch[2].trim(),
        });
      }
    }

    if (tasks.length === 0) {
      throw new Error(`No task found in ${tasksPath}`);
    }

    console.warn(`📋 [parse-tasks] ${tasks.length} tasks found.`);
    return tasks;
  },
});
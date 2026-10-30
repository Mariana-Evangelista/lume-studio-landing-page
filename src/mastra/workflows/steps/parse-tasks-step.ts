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
      sectionId: z.string()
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
      sectionId: string
    }[] = [];

    let currentGroupTitle = "";

    for (const line of lines) {
      
      const trimmed = line.trim();
      
      const groupMatch = trimmed.match(/^##\s+(\d+\.)\s+(?!- \[)/);
      if (groupMatch) {
        currentGroupTitle = trimmed.replace(/^##\s+/, "").trim();
        continue;
      }

      const taskMatch = trimmed.match(/^[-*]\s+\[\s*\]\s+(?:(\d+(?:\.\d+)*)[\s—–-]+)?(?:\[section:([^\]]+)\]\s+)?(.+)$/);
      if (taskMatch) {
        const idPart = taskMatch[1];      
        const sectionId = taskMatch[2];   
        const descPart = taskMatch[3];    
        tasks.push({
          runId: inputData.runId,
          pageSpec: inputData.pageSpec,
          projectId: inputData.projectId,
          changeId: inputData.changeId,
          taskId: idPart ? `task-${idPart.replace(/\./g, "-")}` : `task-${tasks.length + 1}`,
          taskTitle: currentGroupTitle || "General Tasks",
          taskDescription: descPart.trim(),
          sectionId: sectionId || "global", 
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
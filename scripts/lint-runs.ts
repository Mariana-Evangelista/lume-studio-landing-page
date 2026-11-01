import "dotenv/config";
import Database from "better-sqlite3";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

async function getTaskIndex(taskId: string): Promise<number | null> {
  try {
    const tasksPath = join(process.cwd(), "openspec", "changes");

  
    const fs = await import("node:fs/promises");
    const changes = await fs.readdir(tasksPath);

    for (const change of changes) {
      const filePath = join(tasksPath, change, "tasks.md");
      try {
        const content = await readFile(filePath, "utf-8");
        const lines = content.split("\n");
        let index = 0;

        for (const line of lines) {
     
          if (/^[-*]\s+\[\s*\]/.test(line.trim())) {
            if (line.includes(taskId)) {
              return index;
            }
            index++;
          }
        }
      } catch {
        void 0
      }
    }

    return null;
  } catch {
    return null;
  }
}

async function main() {
  const db = new Database("data/mastra.db");

  const rows = db.prepare(`
    SELECT 
      run_id, 
      workflow_name, 
      "createdAt" AS created_at,
      snapshot
    FROM mastra_workflow_snapshot
    WHERE json_extract(snapshot, '$.status') = 'suspended'
    ORDER BY created_at DESC
    LIMIT 10
  `).all() as Array<{
    run_id: string;
    workflow_name: string;
    created_at: string;
    snapshot: string;
  }>;

  if (rows.length === 0) {
    console.warn("No suspended runs found in the database.");
    db.close();
    return;
  }

  console.warn("🛑 Suspended runs found:\n");

  for (const row of rows) {
    const snapshot = JSON.parse(row.snapshot);
    let taskId = "unknown";
    let taskIndex: number | null = null;

    const stepContext = snapshot.context?.steps?.["task-workflow"];

    if (stepContext?.inputData?.taskId) {
      taskId = stepContext.inputData.taskId;
      taskIndex = await getTaskIndex(taskId);
    } else if (stepContext?.suspendPayload?.taskId) {
      taskId = stepContext.suspendPayload.taskId;
      taskIndex = await getTaskIndex(taskId);
    } else if (snapshot.context?.inputData?.taskId) {
      taskId = snapshot.context.inputData.taskId;
      taskIndex = await getTaskIndex(taskId);
    }

    console.warn(`- Run ID: ${row.run_id}`);
    console.warn(`  Workflow: ${row.workflow_name}`);
    console.warn(`  Status: ${snapshot.status}`);
    console.warn(`  Date: ${new Date(Number(row.created_at)).toLocaleString()}`);
    console.warn(`  Task ID: ${taskId}`);
    console.warn(
      `  Task Index: ${
        taskIndex !== null ? taskIndex : "Not found in tasks.md"
      }`
    );

    if (taskIndex !== null) {
      console.warn(`\n  💡 To resume, run:`);
      console.warn(`  npm run engine:resume ${row.run_id} ${taskIndex}`);
    }

    console.warn("");
  }

  db.close();
}

main();
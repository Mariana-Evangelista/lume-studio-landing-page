import "dotenv/config";
import Database from "better-sqlite3";
import v8 from "node:v8";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

interface SnapshotRow {
  run_id: string;
  workflow_name: string;
  created_at: number | string;
  snapshot: unknown;
}

interface SnapshotState {
  status?: string;
  parentWorkflow?: { runId?: string; workflowId?: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function getTaskIndex(taskId: string): Promise<number | null> {

  let originalId = taskId;
  if (taskId.startsWith("task-")) {
    originalId = taskId.slice(5).replace(/-/g, ".");
  }

  try {
    const changesDir = join(process.cwd(), "openspec", "changes");
    const changes = await readdir(changesDir);

    for (const change of changes) {
      const filePath = join(changesDir, change, "tasks.md");

      try {
        const content = await readFile(filePath, "utf-8");
        const lines = content.split("\n");
        let index = 0;

        for (const line of lines) {
          if (/^[-*]\s+\[\s*\]/.test(line.trim())) {
            // Busca tanto pelo ID transformado quanto pelo original
            if (line.includes(originalId) || line.includes(taskId)) {
              return index;
            }
            index++;
          }
        }
      } catch {
        void 0;
      }
    }

    return null;
  } catch {
    return null;
  }
}

function findTaskId(value: unknown): string | null {
  if (!isRecord(value)) {
    return null;
  }

  if (typeof value.taskId === "string" && value.taskId.startsWith("task-")) {
    return value.taskId;
  }

  for (const key of Object.keys(value)) {
    const result = findTaskId(value[key]);
    if (result) {
      return result;
    }
  }
  return null;
}

function findParentRunId(value: unknown): string | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    isRecord(value.parentWorkflow) &&
    typeof value.parentWorkflow.runId === "string"
  ) {
    return value.parentWorkflow.runId;
  }

  for (const key of Object.keys(value)) {
    const result = findParentRunId(value[key]);
    if (result) {
      return result;
    }
  }
  return null;
}

function parseSnapshot(raw: unknown): SnapshotState | null {
  try {
    let parsed: unknown;

    if (typeof raw === "string") {
      parsed = JSON.parse(raw);
    } else if (Buffer.isBuffer(raw)) {
      parsed = v8.deserialize(raw);
    } else if (raw instanceof Uint8Array) {
      parsed = v8.deserialize(Buffer.from(raw));
    } else {
      parsed = raw;
    }

    if (typeof parsed === "string") {
      try {
        const inner = JSON.parse(parsed);
        return isRecord(inner) ? (inner as SnapshotState) : null;
      } catch {
        void 0;
      }
    }

    return isRecord(parsed) ? (parsed as SnapshotState) : null;
  } catch {
    return null;
  }
}

function formatDate(value: number | string): string {
  return new Date(value).toLocaleString();
}

async function main(): Promise<void> {
  const db = new Database("data/mastra.db");

  let rows: SnapshotRow[];

  try {
    rows = db
      .prepare(
        `SELECT 
          run_id, 
          workflow_name, 
          "createdAt" AS created_at,
          json(snapshot) AS snapshot
        FROM mastra_workflow_snapshot
        ORDER BY "createdAt" DESC
        LIMIT 20`
      )
      .all() as SnapshotRow[];
  } catch {
    console.error("❌ Failed to query the database. Actual schema:\n");

    const schema = db
      .prepare("PRAGMA table_info(mastra_workflow_snapshot)")
      .all();

    console.warn(schema);
    db.close();
    return;
  }

  if (rows.length === 0) {
    console.warn("No runs found in the database.");
    db.close();
    return;
  }

  console.warn("🛑 Suspended runs found:\n");

  let found = 0;

  for (const row of rows) {
    const snapshot = parseSnapshot(row.snapshot);

    if (!snapshot) {
      console.warn(
        `⚠️ Failed to decode the snapshot for run ${row.run_id}`
      );
      continue;
    }

    const status = snapshot.status ?? "unknown";
    if (status !== "suspended") {
      continue;
    }

    const taskId = findTaskId(snapshot);
    if (!taskId) {
      
      continue;
    }

    found++;

    const taskIndex = await getTaskIndex(taskId);
    const parentRunId = findParentRunId(snapshot);
    const resumeRunId = parentRunId ?? row.run_id;

    console.warn(`- Run ID (child): ${row.run_id}`);
    if (parentRunId) {
      console.warn(`  Run ID (parent): ${parentRunId}`);
    }
    console.warn(`  Workflow: ${row.workflow_name}`);
    console.warn(`  Status: ${status}`);
    console.warn(`  Date: ${formatDate(row.created_at)}`);
    console.warn(`  Task ID: ${taskId}`);
    console.warn(
      `  Task Index: ${
        taskIndex !== null ? taskIndex : "Not found in tasks.md"
      }`
    );

    if (taskIndex !== null) {
      console.warn(`\n  💡 To resume, run:`);
      console.warn(`  npm run engine:resume ${resumeRunId} ${taskIndex}`);
    }

    console.warn("");
  }

  if (found === 0) {
    console.warn(
      "No suspended runs with valid task IDs were found."
    );
  }

  db.close();
}

void main();
import Database from "better-sqlite3";
import type { TaskRun, TaskStatus } from "../types/task-run";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type TaskRunPatch = Partial<
  Omit<TaskRun, "lastError" | "failureSource" | "failureHistory">
> & {
  lastError?: string | null;
  failureSource?: TaskRun["failureSource"] | null;
  failureHistory?: TaskRun["failureHistory"] | null;
};

interface TaskRunRow {
  run_id: string;
  project_id: string;
  change_id: string;
  task_id: string;
  task_title: string;
  task_description: string;
  section_id: string;
  branch: string;
  worktree_path: string;
  base_ref: string;
  commit_sha: string | null;
  pr_number: number | null;
  pr_url: string | null;
  status: TaskStatus;
  attempts: number;
  created_at: string;
  updated_at: string;
  last_error: string | null;
  failure_source: string | null;
  failure_history: string | null;
}

function parseFailureHistory(value: string | null): TaskRun["failureHistory"] {
  if (!value) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as TaskRun["failureHistory"]) : undefined;
  } catch {
    return undefined;
  }
}

export class TaskRunRepository {
  private db: Database.Database;

  constructor(dbPath = "data/task-runs.db") {
    mkdirSync(dirname(dbPath), { recursive: true });

    this.db = new Database(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS task_runs (
        run_id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        change_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        task_title TEXT NOT NULL,            
        task_description TEXT NOT NULL, 
        section_id TEXT NOT NULL,
        branch TEXT NOT NULL,
        worktree_path TEXT NOT NULL,
        base_ref TEXT NOT NULL,
        commit_sha TEXT,
        pr_number INTEGER,
        pr_url TEXT,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_error TEXT,
        failure_source TEXT,
        failure_history TEXT
      );
    `);
    this.ensureFailureColumns();
  }

  private ensureFailureColumns(): void {
    const columns = this.db.prepare("PRAGMA table_info(task_runs)").all() as Array<{
      name: string;
    }>;
    const names = new Set(columns.map((column) => column.name));

    if (!names.has("failure_source")) {
      this.db.exec("ALTER TABLE task_runs ADD COLUMN failure_source TEXT");
    }

    if (!names.has("failure_history")) {
      this.db.exec("ALTER TABLE task_runs ADD COLUMN failure_history TEXT");
    }
  }

  create(run: TaskRun): void {
    this.db
      .prepare(
        `
      INSERT INTO task_runs (
        run_id, project_id, change_id, task_id,task_title,            
        task_description, section_id, branch, worktree_path,
        base_ref, commit_sha, pr_number, pr_url, status, attempts,
        created_at, updated_at, last_error, failure_source, failure_history
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        run.runId,
        run.projectId,
        run.changeId,
        run.taskId,
        run.taskTitle,
        run.taskDescription,
        run.sectionId,
        run.branch,
        run.worktreePath,
        run.baseRef,
        run.commitSha ?? null,
        run.pullRequestNumber ?? null,
        run.pullRequestUrl ?? null,
        run.status,
        run.attempts,
        run.createdAt,
        run.updatedAt,
        run.lastError ?? null,
        run.failureSource ?? null,
        run.failureHistory ? JSON.stringify(run.failureHistory) : null,
      );
  }

  updateStatus(runId: string, status: TaskStatus, patch: TaskRunPatch = {}): void {
    this.updateRow(runId, status, patch);
  }

  /** Persists progress without changing the lifecycle status. */
  update(runId: string, patch: TaskRunPatch): void {
    this.updateRow(runId, undefined, patch);
  }

  private updateRow(runId: string, status: TaskStatus | undefined, patch: TaskRunPatch): void {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (status !== undefined) {
      fields.push("status = ?");
      values.push(status);
    }
    if (patch.commitSha !== undefined) {
      fields.push("commit_sha = ?");
      values.push(patch.commitSha);
    }
    if (patch.pullRequestNumber !== undefined) {
      fields.push("pr_number = ?");
      values.push(patch.pullRequestNumber);
    }
    if (patch.pullRequestUrl !== undefined) {
      fields.push("pr_url = ?");
      values.push(patch.pullRequestUrl);
    }
    if (patch.attempts !== undefined) {
      fields.push("attempts = ?");
      values.push(patch.attempts);
    }
    if (patch.lastError !== undefined) {
      fields.push("last_error = ?");
      values.push(patch.lastError);
    }
    if (patch.failureSource !== undefined) {
      fields.push("failure_source = ?");
      values.push(patch.failureSource ?? null);
    }
    if (patch.failureHistory !== undefined) {
      fields.push("failure_history = ?");
      values.push(patch.failureHistory ? JSON.stringify(patch.failureHistory) : null);
    }

    fields.push("updated_at = ?");
    values.push(new Date().toISOString());
    values.push(runId);

    this.db.prepare(`UPDATE task_runs SET ${fields.join(", ")} WHERE run_id = ?`).run(...values);
  }

  findById(runId: string): TaskRun | undefined {
    const row = this.db.prepare("SELECT * FROM task_runs WHERE run_id = ?").get(runId) as
      TaskRunRow | undefined;
    return row ? this.mapRow(row) : undefined;
  }

  delete(runId: string): void {
    this.db.prepare("DELETE FROM task_runs WHERE run_id = ?").run(runId);
  }

  /** Returns the most recently updated runs first. */
  list(limit = 20): TaskRun[] {
    const rows = this.db
      .prepare("SELECT * FROM task_runs ORDER BY updated_at DESC LIMIT ?")
      .all(limit) as TaskRunRow[];
    return rows.map((row) => this.mapRow(row));
  }

  private mapRow(row: TaskRunRow): TaskRun {
    return {
      runId: row.run_id,
      projectId: row.project_id,
      changeId: row.change_id,
      taskId: row.task_id,
      taskTitle: row.task_title,
      taskDescription: row.task_description,
      sectionId: row.section_id,
      branch: row.branch,
      worktreePath: row.worktree_path,
      baseRef: row.base_ref,
      commitSha: row.commit_sha ?? undefined,
      pullRequestNumber: row.pr_number ?? undefined,
      pullRequestUrl: row.pr_url ?? undefined,
      status: row.status,
      attempts: row.attempts,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastError: row.last_error ?? undefined,
      failureSource: (row.failure_source as TaskRun["failureSource"]) ?? undefined,
      failureHistory: parseFailureHistory(row.failure_history),
    };
  }

  close(): void {
    this.db.close();
  }
}

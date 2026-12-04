import "dotenv/config";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizePageSpec } from "../src/engine/normalizers/page-spec-v2";
import { buildTaskPlan } from "../src/engine/planner/task-plan";
import { validateTaskPlanAgainstSpec } from "../src/engine/planner/task-plan-validation";
import { readTasksFile, writeTasksFile, writeTasksMarkdown } from "../src/mastra/workflows/tasks";

type TaskLike = { id: string; title: string; status: string };

async function findChangeDir(changeId: string): Promise<string | null> {
  const active = join(process.cwd(), "openspec", "changes", changeId);
  if (existsSync(join(active, "tasks.json"))) return active;

  const archive = join(process.cwd(), "openspec", "changes", "archive");
  if (!existsSync(archive)) return null;

  for (const entry of await readdir(archive, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.endsWith(changeId)) continue;
    return join(archive, entry.name);
  }

  return null;
}

const raw = JSON.parse(await readFile(join(process.cwd(), "page-spec.json"), "utf8")) as unknown;
const normalized = normalizePageSpec(raw);
if (!normalized.success) {
  console.error("Invalid PageSpec:");
  for (const error of normalized.errors) console.error(`  - [${error.path}] ${error.message}`);
  process.exit(1);
}

const spec = normalized.data;
const changeId = `add-${spec.project.id}-${spec.project.siteType}`;
const expected = buildTaskPlan(spec, changeId);
const changeDir = await findChangeDir(changeId);
const existingTasks = changeDir
  ? await readTasksFile(changeDir).catch(() => undefined)
  : undefined;
let existing = existingTasks;

const existingById = new Map<string, TaskLike>(
  (existing?.tasks ?? []).map((task) => [task.id, task]),
);
const expectedIds = new Set(expected.tasks.map((task) => task.id));

const added = expected.tasks.filter((task) => !existingById.has(task.id));
const missing = (existing?.tasks ?? []).filter(
  (task) => !expectedIds.has(task.id) && task.status !== "done",
);

console.warn(`Change: ${changeId}`);
console.warn(`Existing tasks: ${existing?.tasks.length ?? 0}`);
console.warn(`Expected tasks: ${expected.tasks.length}`);
console.warn("");

if (added.length === 0 && missing.length === 0) {
  console.warn("No plan changes.");
} else {
  for (const task of added) console.warn(`+ ${task.id} — ${task.title}`);
  for (const task of missing) console.warn(`- ${task.id} — ${task.title} (pending only)`);
}

const done = (existing?.tasks ?? []).filter((task) => task.status === "done").length;
console.warn("");
console.warn(`Done tasks preserved: ${done}`);

if (existing) {
  let issues = validateTaskPlanAgainstSpec(spec, existing);

  if (issues.length > 0 && process.argv.includes("--repair") && changeDir) {
    const expectedById = new Map(expected.tasks.map((task) => [task.id, task]));
    const repaired = {
      ...existing,
      tasks: existing.tasks.map((task) => {
        if (task.status !== "done") return task;
        const target = expectedById.get(task.id);
        if (!target) return task;
        return {
          ...task,
          title: target.title,
          description: target.description,
          acceptance: target.acceptance,
        };
      }),
    };
    await writeTasksFile(changeDir, repaired);
    await writeTasksMarkdown(changeDir, repaired);
    existing = repaired;
    issues = validateTaskPlanAgainstSpec(spec, existing);
    console.warn("");
    console.warn("Repaired done task contracts from the current PageSpec.");
  }

  if (issues.length > 0) {
    console.warn("");
    console.warn("Plan issues that would block a run:");
    for (const issue of issues) console.warn(`  - [${issue.path}] ${issue.message}`);
    process.exitCode = 1;
  }
}

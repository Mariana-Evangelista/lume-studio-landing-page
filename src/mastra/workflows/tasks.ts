import { existsSync } from "node:fs";
import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  HandoffSchema,
  TasksFileSchema,
  type GateError,
  type Handoff,
  type PageSpecV2,
  type TasksFile,
  type WorkflowTask,
} from "../../engine/schemas";

export type TaskBriefInput = {
  runId: string;
  task: WorkflowTask;
  pageSpec: PageSpecV2;
  designManifestPath?: string;
};

export type HandoffResult =
  | { success: true; data: Handoff }
  | { success: false; error: string };

export async function readTasksFile(changeDir: string): Promise<TasksFile> {
  const content = await readFile(join(changeDir, "tasks.json"), "utf8");
  return TasksFileSchema.parse(JSON.parse(content));
}

export async function writeTasksFile(changeDir: string, tasks: TasksFile): Promise<void> {
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.json"), `${JSON.stringify(tasks, null, 2)}\n`, "utf8");
}

export function renderTasksMarkdown(tasks: TasksFile): string {
  const lines = [`# Tasks for ${tasks.changeId}`, ""];

  tasks.tasks.forEach((task, index) => {
    const checked = task.status === "done" ? "x" : " ";
    const page = task.pageId ? `[page:${task.pageId}] ` : "";
    const section = task.sectionId ?? "global";
    lines.push(`## ${index + 1}. ${task.title}`);
    lines.push("");
    lines.push(`- [${checked}] ${task.id} ${page}[section:${section}] ${task.description}`);
    lines.push("");
    lines.push(`**Files:** ${task.files.owned.join(", ") || "(none)"}`);
    lines.push("");
    lines.push("**Acceptance:**");
    for (const acceptance of task.acceptance) {
      lines.push(`- ${acceptance}`);
    }
    lines.push("");
  });

  return `${lines.join("\n").trimEnd()}\n`;
}

export async function writeTasksMarkdown(changeDir: string, tasks: TasksFile): Promise<void> {
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.md"), renderTasksMarkdown(tasks), "utf8");
}

export function nextTask(tasks: TasksFile): { task: WorkflowTask; index: number } | undefined {
  const inProgress = tasks.tasks.findIndex((task) => task.status === "in_progress");
  if (inProgress >= 0) {
    return { task: tasks.tasks[inProgress]!, index: inProgress };
  }

  const pending = tasks.tasks.findIndex((task) => task.status === "pending");
  return pending >= 0 ? { task: tasks.tasks[pending]!, index: pending } : undefined;
}

export function withTaskStatus(tasks: TasksFile, taskId: string, status: WorkflowTask["status"]): TasksFile {
  return {
    ...tasks,
    tasks: tasks.tasks.map((task) => (task.id === taskId ? { ...task, status } : task)),
  };
}

export async function writeTaskBrief(worktreePath: string, input: TaskBriefInput): Promise<string> {
  const { task, pageSpec } = input;
  const mode = pageSpec.project.locales.length > 1 ? "multi" : "single";
  const brief = {
    runId: input.runId,
    taskId: task.id,
    agent: task.agent,
    title: task.title,
    description: task.description,
    pageId: task.pageId,
    sectionId: task.sectionId,
    localization: {
      mode,
      defaultLocale: pageSpec.project.defaultLocale,
      locales: pageSpec.project.locales,
    },
    files: task.files,
    acceptance: task.acceptance,
    behaviors: task.behaviors,
    skills: task.skills,
    dependsOn: task.dependsOn,
    designManifestPath: input.designManifestPath,
    copyPath:
      pageSpec.designReference.type === "prototype"
        ? `${pageSpec.designReference.root}/${pageSpec.designReference.copy}`
        : undefined,
  };

  const path = join(worktreePath, ".workflow", "task.json");
  await mkdir(join(worktreePath, ".workflow"), { recursive: true });
  await writeFile(path, `${JSON.stringify(brief, null, 2)}\n`, "utf8");
  return path;
}

export async function copyDesignArtifacts(sourceRoot: string, worktreePath: string): Promise<void> {
  const targetDir = join(worktreePath, ".workflow");
  await mkdir(targetDir, { recursive: true });

  for (const name of ["design-manifest.json", "design-report.json"]) {
    const source = join(sourceRoot, ".workflow", name);
    if (existsSync(source)) {
      await copyFile(source, join(targetDir, name));
    }
  }
}

export async function readHandoff(worktreePath: string): Promise<HandoffResult> {
  const path = join(worktreePath, ".workflow", "handoff.json");
  if (!existsSync(path)) {
    return { success: false, error: "handoff.json was not written." };
  }

  try {
    const parsed = HandoffSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
    if (!parsed.success) {
      return {
        success: false,
        error: `handoff.json is invalid: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
      };
    }
    return { success: true, data: parsed.data };
  } catch (error) {
    return { success: false, error: `handoff.json is invalid JSON: ${(error as Error).message}` };
  }
}

export async function ensureAgentWorkspace(sourceRoot: string, worktreePath: string): Promise<void> {
  const target = join(worktreePath, ".opencode");
  await mkdir(target, { recursive: true });
  await cp(join(sourceRoot, ".opencode", "agents"), join(target, "agents"), {
    recursive: true,
    force: true,
  });

  for (const skill of ["prototype-to-astro", "astro-production", "workflow-handoff"]) {
    await cp(join(sourceRoot, ".opencode", "skills", skill), join(target, "skills", skill), {
      recursive: true,
      force: true,
    });
  }
}

export async function writeGateError(worktreePath: string, error: GateError): Promise<string> {
  const dir = join(worktreePath, ".workflow");
  await mkdir(dir, { recursive: true });
  const path = join(dir, "gate-error.json");
  await writeFile(path, `${JSON.stringify(error, null, 2)}\n`, "utf8");
  return path;
}

/** Removes a stale gate report so the next task does not read a fixed failure. */
export async function clearGateError(worktreePath: string): Promise<void> {
  await rm(join(worktreePath, ".workflow", "gate-error.json"), { force: true });
}

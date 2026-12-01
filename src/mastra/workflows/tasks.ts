import { existsSync, realpathSync } from "node:fs";
import { execFile } from "node:child_process";
import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { promisify } from "node:util";
import {
  ArchitectureReportSchema,
  DesignManifestSchema,
  GateErrorSchema,
  HandoffSchema,
  TasksFileSchema,
  validateAuditReport,
  type DesignManifest,
  type GateError,
  type Handoff,
  type PageSpecV2,
  type TasksFile,
  type WorkflowTask,
} from "../../engine/schemas";
import { normalizeBranchName, resolveBaseRef } from "../../engine/git/base-ref";
import {
  isCommitRef,
  publishBaseBranch,
  type PublishResult,
} from "../../engine/git/publish-base-branch";
import { pageLocaleForPath } from "../../engine/normalizers/page-spec-v2";
import { auditorReportPath, GENERATED_OUTPUTS } from "../../engine/planner/task-scope";

const execFileAsync = promisify(execFile);

export const TASK_QUALITY_RULES = [
  "Treat prototype/** as read-only evidence for structure, spacing, grid, responsive behavior, assets and every visible text block.",
  "No comments in product code; use English, semantic identifiers.",
  "No px and no arbitrary Tailwind px values; use relative units or canonical utilities.",
  "src/styles/global.css is the only product CSS file; no style tags or style attributes.",
  "Static Astro by default; React only for interactive islands with minimal hydration.",
  "No set:html, inline scripts or inline event handlers.",
  "Split scripts by functionality and load each script only where needed.",
  "Keep modules cohesive by responsibility; avoid one-function files and mixed unrelated helpers.",
  "Run npm run check:code-quality before the handoff; violations are blocking.",
] as const;

export type TaskBriefInput = {
  runId: string;
  task: WorkflowTask;
  pageSpec: PageSpecV2;
  designManifestPath?: string;
};

export type HandoffResult = { success: true; data: Handoff } | { success: false; error: string };

export async function readTasksFile(changeDir: string): Promise<TasksFile> {
  const content = await readFile(join(changeDir, "tasks.json"), "utf8");
  return TasksFileSchema.parse(JSON.parse(content));
}

export async function writeTasksFile(changeDir: string, tasks: TasksFile): Promise<void> {
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.json"), `${JSON.stringify(tasks, null, 2)}\n`, "utf8");
}

export async function readTaskForRun(
  changeId: string,
  taskId: string,
): Promise<WorkflowTask | undefined> {
  const changeDir = join(process.cwd(), "openspec", "changes", changeId);
  const tasks = await readTasksFile(changeDir);
  return tasks.tasks.find((task) => task.id === taskId);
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
    if (task.quality && task.quality.length > 0) {
      lines.push("");
      lines.push("**Quality:**");
      for (const quality of task.quality) {
        lines.push(`- ${quality}`);
      }
    }
    lines.push("");
  });

  return `${lines.join("\n").trimEnd()}\n`;
}

export async function writeTasksMarkdown(changeDir: string, tasks: TasksFile): Promise<void> {
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.md"), renderTasksMarkdown(tasks), "utf8");
}

export type TaskStateCommitResult = {
  committed: boolean;
  reason?: string;
  pushed?: boolean;
};

/**
 * Commits only the task state files so a clone can resume from tasks.json.
 * The commit is scoped with a pathspec; unrelated staged work is left alone.
 */
export async function persistTaskState(
  repoRoot: string,
  changeDir: string,
  message: string,
  expectedBranch?: string,
): Promise<TaskStateCommitResult> {
  if (process.env.WORKFLOW_COMMIT_STATE === "false") {
    return { committed: false, reason: "disabled" };
  }

  const files = ["tasks.json", "tasks.md", ".openspec.yaml"]
    .map((name) => join(changeDir, name))
    .filter((path) => existsSync(path));

  if (files.length === 0) {
    return { committed: false, reason: "no task files" };
  }

  try {
    const { stdout } = await execFileAsync("git", ["rev-parse", "--show-toplevel"], {
      cwd: repoRoot,
    });
    const root = realpathSync.native(stdout.trim());
    const paths = files
      .map((path) => relative(root, realpathSync.native(path)).replaceAll("\\", "/"))
      .filter((path) => path.length > 0 && !path.startsWith("..") && !isAbsolute(path));

    if (paths.length === 0) {
      return { committed: false, reason: "outside repository" };
    }

    if (expectedBranch) {
      const current = await execFileAsync("git", ["symbolic-ref", "--short", "HEAD"], {
        cwd: root,
      })
        .then(({ stdout }) => stdout.trim())
        .catch(() => null);

      if (current !== expectedBranch) {
        return {
          committed: false,
          reason: `branch-mismatch: ${current ?? "detached HEAD"}`,
        };
      }
    }

    const status = await execFileAsync("git", ["status", "--porcelain", "--", ...paths], {
      cwd: root,
    });
    if (!status.stdout.trim()) {
      return { committed: false, reason: "already committed" };
    }

    await execFileAsync("git", ["add", "--", ...paths], { cwd: root });

    const staged = await execFileAsync("git", ["diff", "--cached", "--name-only", "--", ...paths], {
      cwd: root,
    });
    if (!staged.stdout.trim()) {
      return { committed: false, reason: "already committed" };
    }

    await execFileAsync("git", ["commit", "-m", message, "--", ...paths], { cwd: root });

    return { committed: true };
  } catch (error) {
    console.warn(`⚠️ Could not persist task state: ${(error as Error).message}`);
    return { committed: false, reason: (error as Error).message };
  }
}

function reportPublishFailure(result: PublishResult, branch: string): void {
  if (result.reason === "push-failed" || result.reason === "fetch-failed") {
    console.warn(`⚠️ Could not publish workflow state to origin/${branch}: ${result.detail}`);
    console.warn(`   Push it manually with: git push origin HEAD:${branch}`);
    return;
  }

  if (result.reason === "non-workflow-commits") {
    console.warn(
      `⚠️ Workflow state was not published: local commits also change ${result.detail}.`,
    );
    console.warn("   Push manually or set WORKFLOW_PUSH_STATE=always to publish everything.");
  }
}

async function resolvePublishBranch(
  repoRoot: string,
  env: NodeJS.ProcessEnv,
): Promise<string | null> {
  try {
    const base = await resolveBaseRef({ repoRoot, env });
    return isCommitRef(base.ref, base.source) ? null : normalizeBranchName(base.branch);
  } catch (error) {
    console.warn(
      `⚠️ Could not resolve the base branch; workflow state stays local: ${(error as Error).message}`,
    );
    return null;
  }
}

async function publishWorkflowState(
  repoRoot: string,
  branch: string | null,
  env: NodeJS.ProcessEnv,
): Promise<boolean> {
  if (!branch) {
    return false;
  }

  const result = await publishBaseBranch({ repoRoot, branch, env });

  if (result.pushed) {
    console.warn(`📤 Published ${result.commits ?? 1} workflow commit(s) to origin/${branch}.`);
    return true;
  }

  reportPublishFailure(result, branch);
  return false;
}

export async function persistAndPublishTaskState(
  repoRoot: string,
  changeDir: string,
  message: string,
  options: { env?: NodeJS.ProcessEnv } = {},
): Promise<TaskStateCommitResult> {
  const env = options.env ?? process.env;
  const branch = await resolvePublishBranch(repoRoot, env);
  const result = await persistTaskState(repoRoot, changeDir, message, branch ?? undefined);

  if (!result.committed) {
    if (result.reason?.startsWith("branch-mismatch")) {
      console.warn(`⚠️ Workflow state was not committed: ${result.reason}.`);
      console.warn(`   Switch to ${branch ?? "the base branch"} before continuing.`);
    }
    return result;
  }

  const pushed = await publishWorkflowState(repoRoot, branch, env);
  return { ...result, pushed };
}

export async function persistAndPublishArchive(
  repoRoot: string,
  changeId: string,
  options: { env?: NodeJS.ProcessEnv } = {},
): Promise<void> {
  const paths = [`openspec/changes/${changeId}`, "openspec/changes/archive", "openspec/specs"];
  const status = await execFileAsync("git", ["status", "--porcelain", "--", ...paths], {
    cwd: repoRoot,
  });

  if (!status.stdout.trim()) {
    return;
  }

  await execFileAsync("git", ["add", "--", ...paths], { cwd: repoRoot });
  const staged = await execFileAsync("git", ["diff", "--cached", "--name-only", "--", ...paths], {
    cwd: repoRoot,
  });

  if (!staged.stdout.trim()) {
    return;
  }

  await execFileAsync(
    "git",
    ["commit", "-m", `chore(workflow): archive ${changeId}`, "--", ...paths],
    { cwd: repoRoot },
  );

  const env = options.env ?? process.env;
  const branch = await resolvePublishBranch(repoRoot, env);
  await publishWorkflowState(repoRoot, branch, env);
}

export function nextTask(tasks: TasksFile): { task: WorkflowTask; index: number } | undefined {
  const inProgress = tasks.tasks.findIndex((task) => task.status === "in_progress");
  if (inProgress >= 0) {
    return { task: tasks.tasks[inProgress]!, index: inProgress };
  }

  const done = new Set(tasks.tasks.filter((task) => task.status === "done").map((task) => task.id));
  const pending = tasks.tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => task.status === "pending");
  const eligible = pending.find(({ task }) =>
    task.dependsOn.every((dependency) => done.has(dependency)),
  );
  if (eligible) {
    return eligible;
  }

  if (pending.length > 0) {
    const waiting = pending
      .map(({ task }) => {
        const missing = task.dependsOn.filter((dependency) => !done.has(dependency));
        return `${task.id} waits for ${missing.join(", ")}`;
      })
      .join("; ");
    throw new Error(`No pending task is eligible to start: ${waiting}.`);
  }

  const blocked = tasks.tasks.filter((task) => task.status === "blocked");
  if (blocked.length > 0) {
    throw new Error(`Task plan is blocked: ${blocked.map((task) => task.id).join(", ")}.`);
  }

  return undefined;
}

export function withTaskStatus(
  tasks: TasksFile,
  taskId: string,
  status: WorkflowTask["status"],
): TasksFile {
  return {
    ...tasks,
    tasks: tasks.tasks.map((task) => (task.id === taskId ? { ...task, status } : task)),
  };
}

type TaskManifestContext = {
  texts?: Record<string, string[]>;
  section: DesignManifest["sections"][number];
  globalTokens: DesignManifest["globalTokens"];
  viewports: DesignManifest["viewports"];
};

async function readTaskManifestContext(
  worktreePath: string,
  manifestPath: string | undefined,
  pageId: string | undefined,
  sectionId: string | undefined,
): Promise<TaskManifestContext | undefined> {
  if (!manifestPath || !sectionId) return undefined;

  const path = join(worktreePath, manifestPath);
  if (!existsSync(path)) return undefined;

  try {
    const parsed = DesignManifestSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
    if (!parsed.success) return undefined;

    const resolvedPageId = pageId ?? "index";
    const section =
      parsed.data.sections.find((candidate) => candidate.id === sectionId) ??
      parsed.data.sections.find(
        (candidate) => candidate.id === `${resolvedPageId}--${sectionId}`,
      ) ??
      parsed.data.sections.find((candidate) => candidate.id.endsWith(`--${sectionId}`));
    if (!section) return undefined;

    const texts: Record<string, string[]> = {};
    for (const [viewport, entries] of Object.entries(section.texts)) {
      const values = entries.map((entry) => entry.text);
      if (values.length > 0) texts[viewport] = values;
    }

    return {
      ...(Object.keys(texts).length > 0 ? { texts } : {}),
      section,
      globalTokens: parsed.data.globalTokens,
      viewports: parsed.data.viewports,
    };
  } catch {
    return undefined;
  }
}

export async function writeTaskBrief(worktreePath: string, input: TaskBriefInput): Promise<string> {
  const { task, pageSpec } = input;
  const mode = pageSpec.project.locales.length > 1 ? "multi" : "single";
  const page = task.pageId
    ? pageSpec.content.pages.find((candidate) => candidate.id === task.pageId)
    : undefined;
  const reference = pageSpec.designReference;
  const manifestContext = await readTaskManifestContext(
    worktreePath,
    input.designManifestPath,
    task.pageId,
    task.sectionId,
  );
  const prototype =
    reference.type === "prototype"
      ? {
          root: reference.root,
          entry: `${reference.root}/${reference.entry}`,
          report: `${reference.root}/${reference.report}`,
          copy: `${reference.root}/${reference.copy}`,
          screenshots: `${reference.root}/${reference.screenshots}`,
          assets: `${reference.root}/assets/**`,
        }
      : undefined;
  const brief = {
    runId: input.runId,
    taskId: task.id,
    agent: task.agent,
    title: task.title,
    description: task.description,
    pageId: task.pageId,
    page: page
      ? {
          id: page.id,
          path: page.path,
          locale: pageLocaleForPath(page.path, pageSpec.project),
        }
      : undefined,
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
    quality: {
      gate: "npm run check:code-quality",
      rules: [...TASK_QUALITY_RULES, ...(task.quality ?? [])],
    },
    ...(pageSpec.rules.length > 0
      ? {
          projectRules: pageSpec.rules,
          projectRulesInstruction: "These project rules are mandatory for this task.",
        }
      : {}),
    dependsOn: task.dependsOn,
    designManifestPath: input.designManifestPath,
    ...(manifestContext?.texts ? { taskTexts: manifestContext.texts } : {}),
    ...(manifestContext
      ? {
          designManifest: {
            section: manifestContext.section,
            globalTokens: manifestContext.globalTokens,
            viewports: manifestContext.viewports,
          },
        }
      : {}),
    prototype,
    generated: [...GENERATED_OUTPUTS],
    fonts: reference.type === "prototype" ? reference.fonts : [],
    missingSpecScope:
      "List only inputs or evidence that block this task. Record gaps owned by later tasks in deviations.",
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

  for (const name of ["design-report.json"]) {
    const source = join(sourceRoot, ".workflow", name);
    if (existsSync(source)) {
      await copyFile(source, join(targetDir, name));
    }
  }

  for (const name of ["design-manifests", "prototype-screenshots", "fonts-cache"]) {
    const source = join(sourceRoot, ".workflow", name);
    if (existsSync(source)) {
      await cp(source, join(targetDir, name), { recursive: true, force: true });
    }
  }

  const publicFonts = join(sourceRoot, "public", "fonts");
  if (existsSync(publicFonts)) {
    await cp(publicFonts, join(worktreePath, "public", "fonts"), {
      recursive: true,
      force: true,
    });
  }

  await rm(join(targetDir, "design-manifest.json"), { force: true });
  await rm(join(targetDir, "design-manifests", "home.json"), { force: true });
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
        error: `handoff.json is invalid: ${parsed.error.issues
          .map((issue) => {
            const path = issue.path.length > 0 ? issue.path.join(".") : "handoff";
            return `${path}: ${issue.message}`;
          })
          .join("; ")}`,
      };
    }
    return { success: true, data: parsed.data };
  } catch (error) {
    return { success: false, error: `handoff.json is invalid JSON: ${(error as Error).message}` };
  }
}

const HANDOFF_GRACE_ATTEMPTS = 15;
const HANDOFF_GRACE_DELAY_MS = 2000;
const HANDOFF_NOT_WRITTEN = "handoff.json was not written.";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Reads the handoff of a finished agent turn, waiting briefly when the file has
 * not appeared yet. The ACP turn can end a few seconds before the agent writes
 * its final handoff, and failing on that race loses a completed attempt.
 */
export async function readHandoffWithGrace(
  worktreePath: string,
  options: { attempts?: number; delayMs?: number } = {},
): Promise<HandoffResult> {
  let result = await readHandoff(worktreePath);
  const attempts = options.attempts ?? HANDOFF_GRACE_ATTEMPTS;
  const delayMs = options.delayMs ?? HANDOFF_GRACE_DELAY_MS;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (result.success) break;
    if (result.error !== HANDOFF_NOT_WRITTEN) break;
    await delay(delayMs);
    result = await readHandoff(worktreePath);
  }

  return result;
}

export type AuditorHandoffResult =
  { success: true; handoff: Handoff; path: string } | { success: false; error: string };

/**
 * Auditors only write `.workflow/<role>-report.json`. The engine derives the
 * handoff so the workflow contract stays identical for every role.
 */
export async function writeAuditorHandoff(
  worktreePath: string,
  task: WorkflowTask,
): Promise<AuditorHandoffResult> {
  const reportPath = auditorReportPath(task.agent);
  if (!reportPath) {
    return { success: false, error: `Task ${task.id} is not an audit task.` };
  }

  if (!existsSync(join(worktreePath, reportPath))) {
    return { success: false, error: `${reportPath} was not written by the auditor.` };
  }

  const reportText = await readFile(join(worktreePath, reportPath), "utf8");

  if (task.agent === "architecture-reviewer") {
    try {
      const parsed = ArchitectureReportSchema.safeParse(JSON.parse(reportText));
      if (!parsed.success) {
        return {
          success: false,
          error: `${reportPath} is invalid: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
        };
      }
      const errors = parsed.data.findings.filter((finding) => finding.severity === "error");
      if (parsed.data.status === "changes-required" || errors.length > 0) {
        const findings = errors
          .map((finding) => `${finding.rule} at ${finding.file}: ${finding.evidence}`)
          .join("; ");
        return {
          success: false,
          error: `Architecture review blocked the workflow: ${parsed.data.summary}${findings ? ` (${findings})` : ""}`,
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `${reportPath} is invalid JSON: ${(error as Error).message}`,
      };
    }
  }

  if (
    task.agent === "seo-auditor" ||
    task.agent === "qa-reviewer" ||
    task.agent === "cro-auditor"
  ) {
    const audit = validateAuditReport(task.agent, reportText);
    if (!audit.success) {
      return { success: false, error: `${reportPath} ${audit.error}` };
    }
    if (audit.blockers.length > 0) {
      return {
        success: false,
        error: `${reportPath} blocked the workflow: ${audit.blockers.join("; ")}`,
      };
    }
  }

  const handoff: Handoff = {
    taskId: task.id,
    status: "done",
    filesChanged: [reportPath],
    verification: [],
    deviations: [],
    missingSpec: [],
  };
  const path = join(worktreePath, ".workflow", "handoff.json");
  await mkdir(join(worktreePath, ".workflow"), { recursive: true });
  await writeFile(path, `${JSON.stringify(handoff, null, 2)}\n`, "utf8");

  return { success: true, handoff, path };
}

export async function ensureAgentWorkspace(
  sourceRoot: string,
  worktreePath: string,
  skills: string[] = [],
): Promise<void> {
  const target = join(worktreePath, ".opencode");
  await mkdir(target, { recursive: true });
  const agentsTarget = join(target, "agents");
  const agentsSource = join(sourceRoot, ".opencode", "agents");
  if (existsSync(agentsSource) && !existsSync(agentsTarget)) {
    await cp(agentsSource, agentsTarget, {
      recursive: true,
      force: true,
    });
  }

  const requested = new Set([
    "prototype-to-astro",
    "astro-production",
    "workflow-handoff",
    ...skills,
  ]);
  for (const skill of requested) {
    if (!/^[a-z0-9-]+$/.test(skill)) continue;
    const source = join(sourceRoot, ".opencode", "skills", skill);
    const destination = join(target, "skills", skill);
    if (!existsSync(source) || existsSync(destination)) continue;
    await cp(source, destination, {
      recursive: true,
      force: true,
    });
  }
}

export async function readGateErrors(worktreePath: string): Promise<GateError[]> {
  const path = join(worktreePath, ".workflow", "gate-errors.json");
  if (!existsSync(path)) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(await readFile(path, "utf8"));
    const result = GateErrorSchema.array().safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export async function writeGateError(worktreePath: string, error: GateError): Promise<GateError[]> {
  const recorded = GateErrorSchema.parse(error);
  const dir = join(worktreePath, ".workflow");
  await mkdir(dir, { recursive: true });
  const path = join(dir, "gate-error.json");
  const history = [...(await readGateErrors(worktreePath)), recorded];
  await writeFile(path, `${JSON.stringify(recorded, null, 2)}\n`, "utf8");
  await writeFile(join(dir, "gate-errors.json"), `${JSON.stringify(history, null, 2)}\n`, "utf8");
  return history;
}

/** Removes stale gate reports so the next task does not read a fixed failure. */
export async function clearGateError(worktreePath: string): Promise<void> {
  await rm(join(worktreePath, ".workflow", "gate-error.json"), { force: true });
  await rm(join(worktreePath, ".workflow", "gate-errors.json"), { force: true });
}

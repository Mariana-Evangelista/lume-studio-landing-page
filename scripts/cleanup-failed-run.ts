import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import Database from "better-sqlite3";
import { GitHeadlessAdapter } from "../src/engine/adapters/git-headless-adapter";
import type { FailureSource } from "../src/engine/failures/failure";
import { removeWorktreeDirectory } from "../src/engine/lifecycles/cleanup-worktree";
import { unlinkDependencyLink } from "../src/engine/worktree/node-modules-link";
import { TaskRunRepository } from "../src/engine/persistence/task-run-repository";

const execFileAsync = promisify(execFile);

export type CleanupFailedRunOptions = {
  domainRunId?: string;
  mastraRunId?: string;
  source?: FailureSource;
};

export type CleanupFailedRunResult = {
  cleaned: boolean;
  reason?: string;
  errors: string[];
};

async function run(command: string, args: string[]): Promise<string | undefined> {
  try {
    await execFileAsync(command, args, {
      cwd: process.cwd(),
      timeout: 120_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function capture(command: string, args: string[]): Promise<string> {
  try {
    const result = await execFileAsync(command, args, {
      cwd: process.cwd(),
      timeout: 60_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    return result.stdout.trim();
  } catch {
    return "";
  }
}

async function closeOpenPullRequest(branch: string, errors: string[]): Promise<void> {
  const number = await capture("gh", [
    "pr",
    "list",
    "--head",
    branch,
    "--state",
    "open",
    "--json",
    "number",
    "--jq",
    ".[0].number",
  ]);
  if (!number) return;

  const error = await run("gh", [
    "pr",
    "close",
    number,
    "--comment",
    "Closed automatically because the run stopped with an engine or workflow failure.",
  ]);
  if (error) errors.push(`close PR #${number}: ${error}`);
}

async function removeWorktree(worktreePath: string, errors: string[]): Promise<boolean> {
  if (!existsSync(worktreePath)) return true;

  await unlinkDependencyLink(worktreePath);

  const adapter = new GitHeadlessAdapter(process.cwd());
  try {
    await adapter.remove(worktreePath);
  } catch (error) {
    errors.push(`git worktree remove: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (existsSync(worktreePath)) {
    try {
      await removeWorktreeDirectory(worktreePath);
    } catch (error) {
      errors.push(`remove worktree: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  try {
    await adapter.prune();
  } catch (error) {
    errors.push(`prune worktrees: ${error instanceof Error ? error.message : String(error)}`);
  }

  return !existsSync(worktreePath);
}

async function deleteBranches(branch: string, errors: string[]): Promise<void> {
  const localError = await run("git", ["branch", "-D", branch]);
  if (localError && !/not found/i.test(localError)) {
    errors.push(`delete local branch: ${localError}`);
  }

  const remoteError = await run("git", ["push", "origin", "--delete", branch]);
  if (remoteError && !/remote ref does not exist|not found/i.test(remoteError)) {
    errors.push(`delete remote branch: ${remoteError}`);
  }
}

function deleteMastraRun(runId: string, errors: string[]): void {
  const path = join(process.cwd(), "data", "mastra.db");
  if (!existsSync(path)) return;

  let db: Database.Database | undefined;
  try {
    db = new Database(path);
    db.prepare("DELETE FROM mastra_workflow_snapshot WHERE run_id = ?").run(runId);
    db.prepare("DELETE FROM mastra_workflow_run_owners WHERE runId = ?").run(runId);
  } catch (error) {
    errors.push(`delete Mastra run: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    db?.close();
  }
}

export async function cleanupFailedRun(
  options: CleanupFailedRunOptions,
): Promise<CleanupFailedRunResult> {
  const errors: string[] = [];
  const repo = new TaskRunRepository();
  const run = options.domainRunId ? repo.findById(options.domainRunId) : undefined;
  const source = run?.failureSource ?? options.source;

  if (run && source === "code") {
    repo.close();
    return {
      cleaned: false,
      reason: source
        ? `Failure source is ${source}; the run is kept for inspection.`
        : "No engine or workflow failure was recorded.",
      errors,
    };
  }

  if (!run && options.source && options.source !== "engine" && options.source !== "workflow") {
    repo.close();
    return {
      cleaned: false,
      reason: `Failure source is ${options.source}; the run is kept for inspection.`,
      errors,
    };
  }

  if (!run && !options.mastraRunId) {
    repo.close();
    return {
      cleaned: false,
      reason: "No run artifacts were found to clean.",
      errors,
    };
  }

  let cleaned = false;

  if (run) {
    const worktreeRemoved = await removeWorktree(run.worktreePath, errors);
    if (!worktreeRemoved) {
      repo.updateStatus(run.runId, "failed", {
        lastError: `Cleanup failed: ${errors.join("; ")}`,
      });
      repo.close();
      return {
        cleaned: false,
        reason: "The worktree could not be removed; the run was kept for inspection.",
        errors,
      };
    }

    await closeOpenPullRequest(run.branch, errors);
    await deleteBranches(run.branch, errors);
    try {
      repo.delete(run.runId);
      cleaned = true;
    } catch (error) {
      errors.push(`delete TaskRun: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (options.mastraRunId) {
    deleteMastraRun(options.mastraRunId, errors);
    cleaned = true;
  }

  repo.close();

  return {
    cleaned,
    reason: cleaned ? undefined : "No run artifacts were found.",
    errors,
  };
}

function cliOptions(args: string[]): CleanupFailedRunOptions {
  const value = (name: string): string | undefined => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  return {
    domainRunId: value("--domain"),
    mastraRunId: value("--mastra"),
    source: value("--source") as FailureSource | undefined,
  };
}

if (process.argv[1]?.endsWith("cleanup-failed-run.ts")) {
  void cleanupFailedRun(cliOptions(process.argv.slice(2))).then((result) => {
    console.warn(JSON.stringify(result, null, 2));
  });
}

import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { WorktreeAdapter } from "../adapters/worktree-adapter";
import type { TaskRunRepository } from "../persistence/task-run-repository";
import { dependencyTreeSignature } from "../worktree/dependency-state";
import {
  assertNoDependencyLink,
  isDependencyLink,
  unlinkDependencyLink,
} from "../worktree/node-modules-link";

export type CleanupOptions = {
  preserveLogs?: boolean;
  artifactsDir?: string;
};

/** Statuses that are safe to clean: the PR has merged or the task completed. */
const CLEANUP_READY_STATUSES = new Set(["merged", "completed"]);

const REMOVE_ATTEMPTS = 2;
const REMOVE_RETRY_DELAY_MS = 500;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanupRoot(): string {
  return process.env.WORKFLOW_CLEANUP_DIR ?? join(process.cwd(), "data", "cleanup", "node-modules");
}

function pendingPath(): string {
  return join(cleanupRoot(), "pending.json");
}

async function readPendingPaths(): Promise<string[]> {
  try {
    const raw = await readFile(pendingPath(), "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

async function writePendingPaths(paths: string[]): Promise<void> {
  await mkdir(cleanupRoot(), { recursive: true });
  const unique = [...new Set(paths)];
  if (unique.length === 0) {
    await rm(pendingPath(), { force: true });
    return;
  }
  await writeFile(pendingPath(), `${JSON.stringify(unique, null, 2)}\n`, "utf-8");
}

export async function retryPendingModuleCleanup(): Promise<void> {
  const pending = await readPendingPaths();
  if (pending.length === 0) return;

  const remaining: string[] = [];
  for (const path of pending) {
    try {
      await rm(path, { recursive: true, force: true, maxRetries: 1, retryDelay: 200 });
    } catch {
      remaining.push(path);
    }
  }
  await writePendingPaths(remaining);
  if (remaining.length > 0) {
    console.warn(
      `ℹ️ ${remaining.length} quarantined node_modules path(s) still locked; will retry on the next cleanup.`,
    );
  }
}

async function quarantineNodeModules(worktreePath: string, runId: string): Promise<void> {
  if (process.platform !== "win32") return;

  const modulesPath = join(worktreePath, "node_modules");
  if (!existsSync(modulesPath)) return;

  if (isDependencyLink(modulesPath)) {
    await unlinkDependencyLink(worktreePath);
    assertNoDependencyLink(worktreePath);
    return;
  }

  await mkdir(cleanupRoot(), { recursive: true });
  const target = join(cleanupRoot(), `${runId}-${Date.now()}`);

  try {
    await rename(modulesPath, target);
  } catch {
    return;
  }

  const pending = await readPendingPaths();
  await writePendingPaths([...pending, target]);

  try {
    await rm(target, { recursive: true, force: true, maxRetries: 1, retryDelay: 200 });
    await writePendingPaths((await readPendingPaths()).filter((path) => path !== target));
  } catch {
    console.warn(`ℹ️ node_modules moved to quarantine and will be retried later: ${target}`);
  }
}

export async function removeWorktreeDirectory(worktreePath: string): Promise<void> {
  let lastError: unknown;

  await unlinkDependencyLink(worktreePath);

  for (let attempt = 1; attempt <= REMOVE_ATTEMPTS; attempt += 1) {
    try {
      await rm(worktreePath, {
        recursive: true,
        force: true,
        maxRetries: 1,
        retryDelay: 200,
      });
      return;
    } catch (error: unknown) {
      lastError = error;
      if (attempt < REMOVE_ATTEMPTS) {
        await wait(REMOVE_RETRY_DELAY_MS * attempt);
      }
    }
  }

  const quarantinePath = `${worktreePath}.delete-${Date.now()}`;
  try {
    await rename(worktreePath, quarantinePath);
  } catch {
    throw new Error(`Could not remove worktree "${worktreePath}": ${(lastError as Error).message}`);
  }

  try {
    await rm(quarantinePath, {
      recursive: true,
      force: true,
      maxRetries: 1,
      retryDelay: 200,
    });
  } catch (error: unknown) {
    await writePendingPaths([...(await readPendingPaths()), quarantinePath]);
    console.warn(
      `ℹ️ Worktree quarantined at "${quarantinePath}"; will retry on the next cleanup: ${(error as Error).message}`,
    );
  }
}

export async function cleanupWorktree(
  runId: string,
  adapter: WorktreeAdapter,
  repo: TaskRunRepository,
  options: CleanupOptions = {},
): Promise<void> {
  const { preserveLogs = true, artifactsDir = "data/artifacts" } = options;

  await retryPendingModuleCleanup();

  const run = repo.findById(runId);
  if (!run) {
    throw new Error(`TaskRun not found: ${runId}`);
  }

  if (!CLEANUP_READY_STATUSES.has(run.status)) {
    throw new Error(
      `Cleanup is only permitted after merge or completion. Current status: "${run.status}".`,
    );
  }

  if (!existsSync(run.worktreePath)) {
    if (adapter.prune) {
      try {
        await adapter.prune();
      } catch (error: unknown) {
        console.warn(`⚠️ Failed to prune worktree metadata: ${(error as Error).message}`);
      }
    }
    console.warn(`ℹ️ Worktree already removed: ${run.worktreePath}`);
    return;
  }

  if (preserveLogs) {
    const destination = join(artifactsDir, runId);
    await mkdir(destination, { recursive: true });

    const pathsToPreserve = [".workflow", "playwright-report", "test-results", "logs"];

    for (const relativePath of pathsToPreserve) {
      const source = join(run.worktreePath, relativePath);
      const target = join(destination, relativePath);
      try {
        await cp(source, target, { recursive: true });
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
          console.warn(`⚠️ Failed to preserve ${relativePath}: ${(err as Error).message}`);
        }
      }
    }
  }

  await quarantineNodeModules(run.worktreePath, runId);
  assertNoDependencyLink(run.worktreePath);

  const repositorySignature = dependencyTreeSignature(process.cwd());

  let adapterError: unknown;
  try {
    await adapter.remove(run.worktreePath);
  } catch (error: unknown) {
    adapterError = error;
  }

  let fallbackError: unknown;
  if (existsSync(run.worktreePath)) {
    try {
      await removeWorktreeDirectory(run.worktreePath);
    } catch (error: unknown) {
      fallbackError = error;
    }
  }

  if (dependencyTreeSignature(process.cwd()) !== repositorySignature) {
    throw new Error(
      `Removing worktree "${run.worktreePath}" changed the repository node_modules. Run npm ci in the repository root before continuing.`,
    );
  }

  if (existsSync(run.worktreePath)) {
    const reason = (fallbackError ?? adapterError) as Error | undefined;
    console.warn(
      `⚠️ Worktree directory left for later cleanup: ${reason?.message ?? "unknown error"}`,
    );
  }

  if (adapter.prune) {
    try {
      await adapter.prune();
    } catch (error: unknown) {
      console.warn(`⚠️ Failed to prune worktree metadata: ${(error as Error).message}`);
    }
  }

  if (!existsSync(run.worktreePath)) {
    console.warn(`✅ Removed Worktree: ${run.worktreePath}`);
  }
  if (preserveLogs) {
    console.warn(`📦 Artifacts preserved in: ${join(artifactsDir, runId)}`);
  }
}

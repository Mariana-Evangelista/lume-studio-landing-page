import { execFile } from "node:child_process";
import { existsSync, lstatSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  declaredDependencies,
  missingDependencies,
  repositoryDependenciesStale,
} from "./dependency-state";

export { declaredDependencies, missingDependencies };

const execFileAsync = promisify(execFile);

const REQUIRED_PACKAGES = ["astro", "eslint", "playwright", "prettier", "typescript"];
const DEPENDENCY_FILES = ["package.json", "package-lock.json"];

export type DependencyLinkResult =
  | { linked: true; target: string }
  | {
      linked: false;
      reason:
        | "worktree-has-modules"
        | "missing-repository-modules"
        | "incomplete-repository-modules"
        | "stale-repository-modules"
        | "dependency-files-missing"
        | "dependency-files-differ"
        | "link-failed";
      detail?: string;
    };

export function isDependencyLink(path: string): boolean {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  return stats?.isSymbolicLink() ?? false;
}

function dependencyLinkPath(worktreePath: string): string {
  return join(worktreePath, "node_modules");
}

/**
 * Removes the worktree node_modules link without touching the repository it
 * points to. A recursive removal must never run while the link exists because
 * git follows junctions on Windows and would delete the shared tree.
 */
export async function unlinkDependencyLink(worktreePath: string): Promise<void> {
  const path = dependencyLinkPath(worktreePath);
  if (!isDependencyLink(path)) return;

  rmSync(path, { recursive: false, force: true });

  if (existsSync(path) || isDependencyLink(path)) {
    throw new Error(
      `Could not remove the node_modules link at "${path}". Refusing to remove the worktree while the shared dependency tree is still reachable.`,
    );
  }
}

export function assertNoDependencyLink(worktreePath: string): void {
  const path = dependencyLinkPath(worktreePath);
  if (isDependencyLink(path)) {
    throw new Error(
      `The worktree at "${worktreePath}" still links node_modules to the repository tree. Remove the link before deleting the worktree.`,
    );
  }
}

async function sameFile(first: string, second: string): Promise<boolean> {
  const [left, right] = await Promise.all([
    readFile(first).catch(() => undefined),
    readFile(second).catch(() => undefined),
  ]);

  if (!left || !right) return false;
  return left.equals(right);
}

/**
 * Links the repository node_modules into a fresh worktree when both checkouts
 * share the exact dependency files and the repository tree is complete and
 * current. The engine falls back to npm ci when anything differs, so the link
 * stays an optimization instead of a risk.
 */
export async function linkRepositoryModules(
  worktreePath: string,
  repoRoot: string,
): Promise<DependencyLinkResult> {
  const linkPath = dependencyLinkPath(worktreePath);
  if (existsSync(linkPath)) {
    return { linked: false, reason: "worktree-has-modules" };
  }

  const target = join(repoRoot, "node_modules");
  if (!existsSync(target)) {
    return { linked: false, reason: "missing-repository-modules" };
  }

  const missing = REQUIRED_PACKAGES.filter((name) => !existsSync(join(target, name)));
  if (missing.length > 0) {
    return {
      linked: false,
      reason: "incomplete-repository-modules",
      detail: `missing ${missing.join(", ")}`,
    };
  }

  for (const file of DEPENDENCY_FILES) {
    if (!existsSync(join(worktreePath, file)) || !existsSync(join(repoRoot, file))) {
      return { linked: false, reason: "dependency-files-missing", detail: file };
    }
    if (!(await sameFile(join(worktreePath, file), join(repoRoot, file)))) {
      return { linked: false, reason: "dependency-files-differ", detail: file };
    }
  }

  const declared = declaredDependencies(join(worktreePath, "package.json"));
  const missingDeclared = missingDependencies(target, declared);
  if (missingDeclared.length > 0) {
    return {
      linked: false,
      reason: "incomplete-repository-modules",
      detail: `missing ${missingDeclared.join(", ")}`,
    };
  }

  if (repositoryDependenciesStale(repoRoot)) {
    return {
      linked: false,
      reason: "stale-repository-modules",
      detail: "package.json and package-lock.json changed after the last install",
    };
  }

  try {
    if (process.platform === "win32") {
      await execFileAsync("cmd", ["/c", "mklink", "/J", linkPath, target]);
    } else {
      const { symlink } = await import("node:fs/promises");
      await symlink(target, linkPath, "dir");
    }
  } catch (error) {
    return {
      linked: false,
      reason: "link-failed",
      detail: error instanceof Error ? error.message : String(error),
    };
  }

  if (!isDependencyLink(linkPath)) {
    return { linked: false, reason: "link-failed", detail: "the link was not created" };
  }

  return { linked: true, target };
}

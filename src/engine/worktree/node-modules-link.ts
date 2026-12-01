import { execFile } from "node:child_process";
import { existsSync, readlinkSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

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
        | "dependency-files-missing"
        | "dependency-files-differ"
        | "link-failed";
      detail?: string;
    };

export function isDependencyLink(path: string): boolean {
  try {
    const target = readlinkSync(path);
    return target.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * Removes the worktree node_modules link without touching the repository it
 * points to. Recursive removals must never traverse a junction.
 */
export async function unlinkDependencyLink(worktreePath: string): Promise<void> {
  const path = join(worktreePath, "node_modules");
  if (!isDependencyLink(path)) return;

  if (process.platform === "win32") {
    await execFileAsync("cmd", ["/c", "rmdir", path]).catch(() => undefined);
    return;
  }

  await rm(path, { force: true }).catch(() => undefined);
}

async function sameFile(first: string, second: string): Promise<boolean> {
  const [left, right] = await Promise.all([
    readFile(first).catch(() => undefined),
    readFile(second).catch(() => undefined),
  ]);

  if (!left || !right) return false;
  return left.equals(right);
}

type PackageManifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

/** Dependency names declared by package.json, excluding optional ones. */
export async function declaredDependencies(packageJsonPath: string): Promise<string[]> {
  try {
    const manifest = JSON.parse(await readFile(packageJsonPath, "utf8")) as PackageManifest;
    return [
      ...new Set([
        ...Object.keys(manifest.dependencies ?? {}),
        ...Object.keys(manifest.devDependencies ?? {}),
      ]),
    ].sort();
  } catch {
    return [];
  }
}

export function missingDependencies(
  modulesRoot: string,
  dependencies: readonly string[],
): string[] {
  return dependencies.filter((name) => !existsSync(join(modulesRoot, name)));
}

/**
 * Links the repository node_modules into a fresh worktree when both checkouts
 * share the exact dependency files. The engine falls back to npm install when
 * anything differs or the repository tree does not satisfy package.json, so the
 * link stays an optimization instead of a risk.
 */
export async function linkRepositoryModules(
  worktreePath: string,
  repoRoot: string,
): Promise<DependencyLinkResult> {
  const linkPath = join(worktreePath, "node_modules");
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

  const declared = await declaredDependencies(join(worktreePath, "package.json"));
  const missingDeclared = missingDependencies(target, declared);
  if (missingDeclared.length > 0) {
    return {
      linked: false,
      reason: "incomplete-repository-modules",
      detail: `missing ${missingDeclared.join(", ")}`,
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

  return { linked: true, target };
}

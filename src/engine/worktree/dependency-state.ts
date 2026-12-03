import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DEPENDENCY_FILES = ["package.json", "package-lock.json"] as const;

const DEPENDENCY_STAMP = join(".workflow", "dependency-stamp.json");
const INSTALLED_LOCK = join("node_modules", ".package-lock.json");

export type DependencyStamp = {
  hash: string;
  syncedAt: string;
};

type PackageManifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

/** Names declared by package.json, excluding optional dependencies. */
export function declaredDependencies(packageJsonPath: string): string[] {
  try {
    const manifest = JSON.parse(readFileSync(packageJsonPath, "utf8")) as PackageManifest;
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

export function missingDependencies(modulesRoot: string, dependencies: readonly string[]): string[] {
  return dependencies.filter((name) => !existsSync(join(modulesRoot, name)));
}

export function dependencyFilesHash(root: string): string | null {
  const hash = createHash("sha256");

  for (const file of DEPENDENCY_FILES) {
    const path = join(root, file);
    if (!existsSync(path)) return null;
    hash.update(readFileSync(path));
  }

  return hash.digest("hex");
}

export function readDependencyStamp(root: string): DependencyStamp | null {
  try {
    const parsed = JSON.parse(readFileSync(join(root, DEPENDENCY_STAMP), "utf8")) as Partial<
      DependencyStamp
    >;
    if (typeof parsed.hash !== "string" || typeof parsed.syncedAt !== "string") return null;
    return { hash: parsed.hash, syncedAt: parsed.syncedAt };
  } catch {
    return null;
  }
}

export function writeDependencyStamp(root: string, hash: string): void {
  mkdirSync(join(root, ".workflow"), { recursive: true });
  writeFileSync(
    join(root, DEPENDENCY_STAMP),
    `${JSON.stringify({ hash, syncedAt: new Date().toISOString() }, null, 2)}\n`,
    "utf8",
  );
}

function newestDependencyFileTime(root: string): number {
  let newest = 0;

  for (const file of DEPENDENCY_FILES) {
    try {
      newest = Math.max(newest, statSync(join(root, file)).mtimeMs);
    } catch {
      return Number.POSITIVE_INFINITY;
    }
  }

  return newest;
}

function installedLockIsCurrent(root: string): boolean {
  const installed = join(root, INSTALLED_LOCK);
  if (!existsSync(installed)) return false;
  return statSync(installed).mtimeMs >= newestDependencyFileTime(root);
}

export function repositoryDependenciesStale(root: string): boolean {
  if (!existsSync(join(root, "package-lock.json"))) return false;

  const hash = dependencyFilesHash(root);
  if (!hash) return true;

  const missing = missingDependencies(
    join(root, "node_modules"),
    declaredDependencies(join(root, "package.json")),
  );
  if (missing.length > 0) return true;

  const stamp = readDependencyStamp(root);
  if (stamp?.hash === hash) return false;

  return !installedLockIsCurrent(root);
}

/** Identity of the installed tree; used to prove a worktree removal never touched it. */
export function dependencyTreeSignature(root: string): string | null {
  try {
    return createHash("sha256").update(readFileSync(join(root, INSTALLED_LOCK))).digest("hex");
  } catch {
    return null;
  }
}

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type DependencyKind = "dependencies" | "devDependencies" | "optionalDependencies";

export type LockfileViolation = {
  name: string;
  kind: DependencyKind | "lock";
  problem: "missing-in-lock" | "extra-in-lock" | "range-mismatch" | "missing-install-entry";
  manifest?: string;
  lock?: string;
};

export type LockfileCheckResult = {
  success: boolean;
  root: string;
  violations: LockfileViolation[];
};

type DependencyMap = Record<string, string>;

type PackageManifest = Partial<Record<DependencyKind, DependencyMap>>;

type LockRootEntry = Partial<Record<DependencyKind, DependencyMap>>;

type Lockfile = {
  lockfileVersion?: number;
  packages?: Record<string, LockRootEntry & { name?: string; version?: string }>;
};

const DEPENDENCY_KINDS: DependencyKind[] = ["dependencies", "devDependencies", "optionalDependencies"];

function describe(violation: LockfileViolation): string {
  const subject = `${violation.kind} "${violation.name}"`;

  switch (violation.problem) {
    case "missing-in-lock":
      return `${subject} is declared in package.json (${violation.manifest}) but missing from the lockfile root entry.`;
    case "extra-in-lock":
      return `${subject} exists in the lockfile root entry (${violation.lock}) but not in package.json.`;
    case "range-mismatch":
      return `${subject} declares ${violation.manifest} in package.json but ${violation.lock} in the lockfile.`;
    case "missing-install-entry":
      return `${subject} is declared in package.json but has no node_modules entry in the lockfile.`;
  }
}

export function describeViolations(violations: readonly LockfileViolation[]): string[] {
  return violations.map(describe);
}

export async function checkLockfile(options: { root?: string } = {}): Promise<LockfileCheckResult> {
  const root = resolve(options.root ?? process.cwd());
  const manifestPath = join(root, "package.json");
  const lockPath = join(root, "package-lock.json");

  if (!existsSync(manifestPath)) {
    throw new Error(`Missing package.json at ${manifestPath}.`);
  }

  if (!existsSync(lockPath)) {
    throw new Error(`Missing package-lock.json at ${lockPath}.`);
  }

  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as PackageManifest;
  const lockfile = JSON.parse(await readFile(lockPath, "utf8")) as Lockfile;
  const lockRoot = lockfile.packages?.[""] ?? {};
  const violations: LockfileViolation[] = [];

  for (const kind of DEPENDENCY_KINDS) {
    const declared = manifest[kind] ?? {};
    const locked = lockRoot[kind] ?? {};
    const names = new Set([...Object.keys(declared), ...Object.keys(locked)]);

    for (const name of [...names].sort()) {
      const manifestRange = declared[name];
      const lockRange = locked[name];

      if (manifestRange !== undefined && lockRange === undefined) {
        violations.push({
          name,
          kind,
          problem: "missing-in-lock",
          manifest: manifestRange,
        });
        continue;
      }

      if (manifestRange === undefined && lockRange !== undefined) {
        violations.push({ name, kind, problem: "extra-in-lock", lock: lockRange });
        continue;
      }

      if (manifestRange !== lockRange) {
        violations.push({
          name,
          kind,
          problem: "range-mismatch",
          manifest: manifestRange,
          lock: lockRange,
        });
        continue;
      }

      if (kind === "optionalDependencies") continue;
      if (!lockfile.packages?.[`node_modules/${name}`]) {
        violations.push({ name, kind, problem: "missing-install-entry" });
      }
    }
  }

  return { success: violations.length === 0, root, violations };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const root = resolve(args.find((argument) => !argument.startsWith("-")) ?? process.cwd());
  const result = await checkLockfile({ root });
  const messages = describeViolations(result.violations);

  if (result.success) {
    console.warn("package.json and package-lock.json are in sync.");
    return;
  }

  console.error("package.json and package-lock.json diverge:");
  for (const message of messages) console.error(`  - ${message}`);
  console.error("Run npm install --package-lock-only in the worktree and commit the lockfile.");
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

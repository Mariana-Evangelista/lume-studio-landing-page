import { execFile } from "node:child_process";
import { existsSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { normalizeBranchName, resolveBaseRef, type GitExecutor } from "../git/base-ref";
import { unlinkDependencyLink } from "../worktree/node-modules-link";

const execFileAsync = promisify(execFile);

const BRANCH_PREFIXES = ["lp", "Mariana-Evangelista"];
const GENERATED_PATHS = [
  "worktrees",
  "playwright-report",
  "test-results",
  ".mastra",
  ".workflow",
  "dist",
  join("openspec", "changes"),
];
const DATABASE_PATTERN = /^(?:mastra|task-runs)\.db(?:-(?:shm|wal))?$/;

export type CleanupOptions = {
  repoRoot?: string;
  env?: NodeJS.ProcessEnv;
  keepDatabase?: boolean;
  log?: (message: string) => void;
  git?: GitExecutor;
};

export type CleanupSummary = {
  baseRef: string | null;
  worktrees: string[];
  branches: string[];
  paths: string[];
};

const defaultGit: GitExecutor = async (args, cwd) => {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
};

async function safeGit(git: GitExecutor, args: string[], cwd: string): Promise<string | null> {
  try {
    return await git(args, cwd);
  } catch {
    return null;
  }
}

function worktreeEntries(output: string): Array<{ path: string; branch?: string }> {
  const entries: Array<{ path: string; branch?: string }> = [];

  for (const block of output.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/);
    const path = lines.find((line) => line.startsWith("worktree "));
    if (!path) continue;

    const branch = lines.find((line) => line.startsWith("branch "));
    entries.push({
      path: path.slice("worktree ".length).trim(),
      branch: branch
        ?.slice("branch ".length)
        .trim()
        .replace(/^refs\/heads\//, ""),
    });
  }

  return entries;
}

function isEngineBranch(branch: string | undefined): boolean {
  if (!branch) return false;
  return BRANCH_PREFIXES.some((prefix) => branch.startsWith(`${prefix}/`));
}

function canonicalPath(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return resolve(path);
  }
}

function isInside(path: string, root: string): boolean {
  const normalize = (value: string): string =>
    process.platform === "win32" ? value.toLowerCase() : value;
  const absolute = normalize(canonicalPath(path));
  const base = normalize(canonicalPath(root));
  return absolute === base || absolute.startsWith(`${base}${sep}`);
}

function branchNames(output: string | null): string[] {
  if (!output) return [];
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Removes workflow leftovers (worktrees, task branches, generated reports and
 * optionally the run databases). Every removal ignores an already-absent entry,
 * so running the command twice is safe. Source and tests are never touched.
 */
export async function cleanupWorkspace(options: CleanupOptions = {}): Promise<CleanupSummary> {
  const repoRoot = resolve(options.repoRoot ?? process.cwd());
  const git = options.git ?? defaultGit;
  const log = options.log ?? ((message: string) => console.warn(message));
  const summary: CleanupSummary = {
    baseRef: null,
    worktrees: [],
    branches: [],
    paths: [],
  };

  let baseBranch: string | null = null;
  try {
    const base = await resolveBaseRef({
      repoRoot,
      env: options.env,
      git,
    });
    summary.baseRef = base.ref;
    baseBranch = normalizeBranchName(base.branch);
    log(`Base ref: ${base.ref} (${base.source})`);
  } catch (error) {
    log(`⚠️ Could not resolve the base ref: ${(error as Error).message}`);
  }

  const worktreesRoot = resolve(join(repoRoot, "worktrees"));
  const listOutput = await safeGit(git, ["worktree", "list", "--porcelain"], repoRoot);
  const workflowWorktrees = listOutput
    ? worktreeEntries(listOutput).filter(
        (entry) => isInside(entry.path, worktreesRoot) || isEngineBranch(entry.branch),
      )
    : [];

  for (const entry of workflowWorktrees) {
    const path = entry.path;
    await unlinkDependencyLink(path);
    try {
      await git(["worktree", "remove", "--force", path], repoRoot);
    } catch {
      rmSync(path, { recursive: true, force: true });
      await safeGit(git, ["worktree", "prune"], repoRoot);
    }

    if (!existsSync(path)) {
      summary.worktrees.push(path);
    }
  }
  await safeGit(git, ["worktree", "prune"], repoRoot);

  const currentBranch = await safeGit(git, ["rev-parse", "--abbrev-ref", "HEAD"], repoRoot);
  const branches = new Set<string>();
  for (const prefix of BRANCH_PREFIXES) {
    const output = await safeGit(
      git,
      ["for-each-ref", "--format=%(refname:short)", `refs/heads/${prefix}`],
      repoRoot,
    );
    for (const branch of branchNames(output)) {
      if (branch === baseBranch || branch === currentBranch) continue;
      branches.add(branch);
    }
  }

  for (const branch of branches) {
    try {
      await git(["branch", "-D", branch], repoRoot);
      summary.branches.push(branch);
    } catch {
      log(`⚠️ Could not delete branch ${branch} (it may still be checked out).`);
    }
  }

  for (const relativePath of GENERATED_PATHS) {
    const target = join(repoRoot, relativePath);
    if (!existsSync(target)) continue;

    if (relativePath === "worktrees") {
      for (const entry of readdirSync(target, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          await unlinkDependencyLink(join(target, entry.name));
        }
      }
    }

    rmSync(target, { recursive: true, force: true });
    summary.paths.push(relativePath);
  }

  if (!options.keepDatabase) {
    const dataDir = join(repoRoot, "data");
    const entries = existsSync(dataDir) ? readdirSync(dataDir) : [];
    for (const entry of entries) {
      if (!DATABASE_PATTERN.test(entry)) continue;
      rmSync(join(dataDir, entry), { force: true });
      summary.paths.push(join("data", entry));
    }
  }

  return summary;
}

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fg from "fast-glob";

const execFileAsync = promisify(execFile);

const PROTECTED_PATH_PREFIXES = [
  "src/mastra/",
  "src/engine/",
  "tests/engine/",
  "scripts/",
  "openspec/",
  ".opencode/",
];

const PROTECTED_PATHS = new Set([
  "page-spec.json",
  "page-spec.schema.json",
  "package.json",
  "package-lock.json",
  "astro.config.mjs",
  "astro.config.ts",
  "playwright.config.ts",
  "tsconfig.json",
  "eslint.config.mjs",
  "opencode.json",
  "AGENTS.md",
  "README.md",
  ".gitignore",
]);

const WORKFLOW_MANAGED_PATHS = new Set([".opencode/opencode.json"]);

export function isProtectedPath(file: string): boolean {
  const normalized = file.replaceAll("\\", "/");
  return (
    PROTECTED_PATHS.has(normalized) ||
    PROTECTED_PATH_PREFIXES.some(
      (prefix) => normalized === prefix.slice(0, -1) || normalized.startsWith(prefix),
    )
  );
}

async function git(worktreePath: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd: worktreePath });
  return stdout.trim();
}

export async function getHeadSha(worktreePath: string): Promise<string> {
  return git(worktreePath, ["rev-parse", "HEAD"]);
}

export type AttemptChanges = {
  head: string;
  changedFiles: string[];
  protectedFiles: string[];
};

export type AttemptChangeOptions = {
  /** Protected paths the task owns; the engine accepts changes to them. */
  allowedProtected?: readonly string[];
};

function normalizeRepoPath(file: string): string {
  return file.replaceAll("\\", "/");
}

function isAllowedProtected(file: string, allowed: readonly string[]): boolean {
  const normalized = normalizeRepoPath(file);

  return allowed.some((entry) => {
    const value = normalizeRepoPath(entry);
    if (value.endsWith("/**")) {
      const prefix = value.slice(0, -2);
      return normalized === prefix.slice(0, -1) || normalized.startsWith(prefix);
    }
    return normalized === value;
  });
}

export async function commitAttemptChanges(
  worktreePath: string,
  headBefore: string,
  message: string,
  files?: string[],
  options: AttemptChangeOptions = {},
): Promise<AttemptChanges> {
  const allowedProtected = options.allowedProtected ?? [];
  const blocks = (file: string): boolean =>
    isProtectedPath(file) &&
    !WORKFLOW_MANAGED_PATHS.has(file) &&
    !isAllowedProtected(file, allowedProtected);
  const { stdout: status } = await execFileAsync(
    "git",
    ["status", "--porcelain", "--untracked-files=all"],
    { cwd: worktreePath },
  );
  const headAfterAgent = await getHeadSha(worktreePath);

  if (!status && headAfterAgent === headBefore) {
    throw new Error("The builder produced no file changes and no commit. Nothing was validated.");
  }

  const requested = files ?? [];
  if (requested.length > 0) {
    const expanded = await fg(requested, { cwd: worktreePath, onlyFiles: false, dot: true });
    const paths = [...new Set([...requested, ...expanded])];
    if (paths.length === 0) {
      throw new Error("The handoff listed no files that exist in the worktree.");
    }
  }

  const statusFiles = statusPaths(status);
  const blockedFiles = statusFiles.filter(
    (file) => !WORKFLOW_MANAGED_PATHS.has(file) && blocks(file),
  );
  const allowedFiles = statusFiles.filter(
    (file) => !WORKFLOW_MANAGED_PATHS.has(file) && !blocks(file),
  );

  if (allowedFiles.length > 0) {
    await git(worktreePath, ["add", "-A", "--", ...allowedFiles]);
    await git(worktreePath, ["commit", "-m", message]);
  } else if (blockedFiles.length === 0 && headAfterAgent === headBefore) {
    throw new Error("The builder produced no product file changes. Nothing was validated.");
  }

  const head = await getHeadSha(worktreePath);
  const changedFiles = (await git(worktreePath, ["diff", "--name-only", `${headBefore}..HEAD`]))
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean);
  const protectedFiles = [...new Set([...changedFiles.filter(blocks), ...blockedFiles])];

  return { head, changedFiles, protectedFiles };
}

function statusPaths(status: string): string[] {
  return status
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      const raw = line.slice(3).trim();
      const arrow = raw.indexOf(" -> ");
      return (arrow >= 0 ? raw.slice(arrow + 4) : raw).replace(/^"|"$/g, "");
    });
}

export async function revertAttemptChanges(
  worktreePath: string,
  headBefore: string,
): Promise<void> {
  await git(worktreePath, ["reset", "--hard", headBefore]);
  await git(worktreePath, ["clean", "-fd"]);
}

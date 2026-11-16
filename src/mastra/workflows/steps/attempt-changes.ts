import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Files owned by the workflow itself. A builder that edits them can silence a
 * failing gate instead of fixing the product code, so every attempt that
 * touches them is reverted and reported as a failure.
 */
const PROTECTED_PATH_PREFIXES = [
  "src/mastra/",
  "src/engine/",
  "tests/engine/",
  "scripts/",
  "openspec/",
  ".opencode/",
];

const PROTECTED_PATHS = new Set(["page-spec.json"]);

export function isProtectedPath(file: string): boolean {
  const normalized = file.replace(/\\/g, "/");
  return (
    PROTECTED_PATHS.has(normalized) ||
    PROTECTED_PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  );
}

async function git(worktreePath: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd: worktreePath });
  return stdout.trim();
}

export async function getHeadSha(worktreePath: string): Promise<string> {
  return git(worktreePath, ["rev-parse", "HEAD"]);
}

export interface AttemptChanges {
  head: string;
  changedFiles: string[];
  protectedFiles: string[];
}

/**
 * Commits whatever the builder left on disk, or accepts the commit it made
 * itself. Failing when nothing changed keeps the correction loop honest: the
 * workflow only validates real work.
 */
export async function commitAttemptChanges(
  worktreePath: string,
  headBefore: string,
  message: string,
): Promise<AttemptChanges> {
  const status = await git(worktreePath, ["status", "--porcelain"]);
  const headAfterAgent = await getHeadSha(worktreePath);

  if (!status && headAfterAgent === headBefore) {
    throw new Error(
      "The builder produced no file changes and no commit. Nothing was validated.",
    );
  }

  if (status) {
    await git(worktreePath, ["add", "-A"]);
    await git(worktreePath, ["commit", "-m", message]);
  }

  const head = await getHeadSha(worktreePath);
  const changedFiles = (
    await git(worktreePath, ["diff", "--name-only", `${headBefore}..HEAD`])
  )
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean);

  return {
    head,
    changedFiles,
    protectedFiles: changedFiles.filter(isProtectedPath),
  };
}

export async function revertAttemptChanges(
  worktreePath: string,
  headBefore: string,
): Promise<void> {
  await git(worktreePath, ["reset", "--hard", headBefore]);
}

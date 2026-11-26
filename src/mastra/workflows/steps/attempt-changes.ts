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

export async function commitAttemptChanges(
  worktreePath: string,
  headBefore: string,
  message: string,
  files?: string[],
): Promise<AttemptChanges> {
  const status = await git(worktreePath, ["status", "--porcelain"]);
  const headAfterAgent = await getHeadSha(worktreePath);

  if (!status && headAfterAgent === headBefore) {
    throw new Error("The builder produced no file changes and no commit. Nothing was validated.");
  }

  if (status) {
    const requested = files ?? [];
    const expanded = requested.length
      ? await fg(requested, { cwd: worktreePath, onlyFiles: false, dot: true })
      : [];
    const paths = [...new Set([...requested, ...expanded])];

    if (requested.length > 0) {
      if (paths.length === 0) {
        throw new Error("The handoff listed no files that exist in the worktree.");
      }
      await git(worktreePath, ["add", "-A", "--", ...paths]);
    } else {
      await git(worktreePath, ["add", "-A"]);
    }

    await git(worktreePath, ["commit", "-m", message]);
  }

  const head = await getHeadSha(worktreePath);
  const changedFiles = (await git(worktreePath, ["diff", "--name-only", `${headBefore}..HEAD`]))
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean);
  const protectedFiles = changedFiles.filter(isProtectedPath);

  return { head, changedFiles, protectedFiles };
}

export async function revertAttemptChanges(
  worktreePath: string,
  headBefore: string,
): Promise<void> {
  await git(worktreePath, ["reset", "--hard", headBefore]);
  await git(worktreePath, ["clean", "-fd"]);
}

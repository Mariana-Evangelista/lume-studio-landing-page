import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type GitExecutor = (args: string[], cwd: string) => Promise<string>;

export type BaseRefSource = "env" | "origin-head" | "remote" | "local";

export type BaseRef = {
  /** Ref used to create the worktree, for example `origin/main`. */
  ref: string;
  /** Branch name used as the PR base, for example `main`. */
  branch: string;
  source: BaseRefSource;
};

export type ResolveBaseRefOptions = {
  repoRoot?: string;
  env?: NodeJS.ProcessEnv;
  git?: GitExecutor;
};

const defaultGit: GitExecutor = async (args, cwd) => {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
};

/** Converts a git ref into the plain branch name used by `gh pr create --base`. */
export function normalizeBranchName(ref: string): string {
  return ref
    .trim()
    .replace(/^refs\/remotes\/[^/]+\//, "")
    .replace(/^refs\/heads\//, "")
    .replace(/^origin\//, "");
}

function createBaseRef(ref: string, source: BaseRefSource): BaseRef {
  const trimmed = ref.trim();
  return {
    ref: trimmed,
    branch: normalizeBranchName(trimmed),
    source,
  };
}

/**
 * Resolves the branch a task worktree should start from.
 *
 * Priority: `BASE_REF` (preferring its `origin/<branch>` when available),
 * `origin/HEAD`, `origin/main`, `origin/master`, local `main`, local `master`.
 * The explicit failure keeps the workflow from silently branching from
 * whatever branch happens to be checked out.
 */
export async function resolveBaseRef(options: ResolveBaseRefOptions = {}): Promise<BaseRef> {
  const repoRoot = options.repoRoot ?? process.cwd();
  const env = options.env ?? process.env;
  const git = options.git ?? defaultGit;

  const run = async (args: string[]): Promise<string | null> => {
    try {
      const value = await git(args, repoRoot);
      return value.length > 0 ? value : null;
    } catch {
      return null;
    }
  };

  const envRef = env.BASE_REF?.trim();
  if (envRef) {
    const isExplicitRemote = /^(origin|refs\/remotes)\//.test(envRef);
    const isCommit = /^[0-9a-f]{7,40}$/i.test(envRef);
    if (!isExplicitRemote && !isCommit) {
      const branch = normalizeBranchName(envRef);
      const remote = await run(["rev-parse", "--verify", "--quiet", `origin/${branch}^{commit}`]);
      if (remote) {
        return createBaseRef(`origin/${branch}`, "remote");
      }
    }
    return createBaseRef(envRef, "env");
  }

  const originHead = await run(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
  if (originHead) {
    return createBaseRef(originHead, "origin-head");
  }

  for (const candidate of ["origin/main", "origin/master"]) {
    const exists = await run(["rev-parse", "--verify", "--quiet", `${candidate}^{commit}`]);
    if (exists) {
      return createBaseRef(candidate, "remote");
    }
  }

  for (const candidate of ["main", "master"]) {
    const exists = await run(["rev-parse", "--verify", "--quiet", `${candidate}^{commit}`]);
    if (exists) {
      return createBaseRef(candidate, "local");
    }
  }

  throw new Error(
    "Unable to resolve the base ref. Set BASE_REF (for example BASE_REF=origin/main) " +
      "or make origin/HEAD available with `git remote set-head origin --auto`.",
  );
}

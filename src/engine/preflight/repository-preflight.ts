import { execFile } from "node:child_process";
import { posix } from "node:path";
import { promisify } from "node:util";
import { resolveBaseRef, type BaseRef, type GitExecutor } from "../git/base-ref";
import { isWorkflowOwnedPath, normalizeGitPath } from "../git/workflow-paths";
import type { PageSpecV2 } from "../schemas";
import type { GhAuthCheck, PreflightError, PreflightWarning } from "./types";

const execFileAsync = promisify(execFile);

const defaultGit: GitExecutor = async (args, cwd) => {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
};

function firstLine(value: string): string {
  return (
    value
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0)
      ?.trim() ?? value.trim()
  );
}

async function defaultCheckGhAuth(cwd: string) {
  try {
    const { stdout, stderr } = await execFileAsync("gh", ["auth", "status"], { cwd });
    return {
      ok: true,
      detail: firstLine(stdout) || firstLine(stderr) || "authenticated",
    };
  } catch (error) {
    const value = error as { stdout?: string; stderr?: string; message?: string };
    return {
      ok: false,
      detail: firstLine(value.stderr || value.stdout || value.message || "not authenticated"),
    };
  }
}

async function aheadContainsOnlyWorkflowState(
  git: GitExecutor,
  cwd: string,
  branch: string,
): Promise<boolean> {
  const output = await tryGit(
    git,
    ["log", "--format=", "--name-only", `origin/${branch}..HEAD`],
    cwd,
  );
  if (output === null) {
    return false;
  }
  const files = output.split(/\r?\n/).map(normalizeGitPath).filter(Boolean);
  return files.every(isWorkflowOwnedPath);
}

export function collectBaseRefPaths(pageSpec: PageSpecV2): string[] {
  const paths = new Set<string>([
    "page-spec.json",
    "public/favicon.ico",
    "public/favicon.svg",
    "public/og.png",
  ]);
  const reference = pageSpec.designReference;

  if (reference.type === "image") {
    paths.add(normalizeGitPath(reference.imagePath));
    return [...paths];
  }

  const root = normalizeGitPath(reference.root);
  paths.add(root);
  paths.add(posix.join(root, normalizeGitPath(reference.entry)));
  paths.add(posix.join(root, normalizeGitPath(reference.copy)));
  paths.add(posix.join(root, normalizeGitPath(reference.screenshots)));

  for (const page of pageSpec.content.pages) {
    if (page.source) {
      paths.add(posix.join(root, normalizeGitPath(page.source)));
    }
  }

  for (const font of reference.fonts) {
    if (font.source !== "local") continue;
    for (const file of font.files) {
      paths.add(normalizeGitPath(file));
    }
  }

  return [...paths];
}

function baseRefPathHint(path: string): string {
  if (path === "page-spec.json") {
    return "Commit page-spec.json to the base branch before running the engine.";
  }

  if (path === "public/favicon.ico" || path === "public/favicon.svg" || path === "public/og.png") {
    return `Commit the manually provided brand asset "${path}" to the base branch before running the engine.`;
  }

  if (path.startsWith("public/fonts/")) {
    return "Commit the declared font files to the base branch before running the engine; the worktree materializer installs them from there.";
  }

  return "Commit the prototype package and its referenced assets to the base branch before running the engine.";
}

async function tryGit(git: GitExecutor, args: string[], cwd: string): Promise<string | null> {
  try {
    return await git(args, cwd);
  } catch {
    return null;
  }
}

export type RepositoryPreflightOptions = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  git?: GitExecutor;
  checkGhAuth?: GhAuthCheck;
};

export async function checkRepositoryPreflight(
  pageSpec: PageSpecV2,
  options: RepositoryPreflightOptions,
): Promise<{
  baseRef?: BaseRef;
  errors: PreflightError[];
  warnings: PreflightWarning[];
}> {
  const { cwd, env } = options;
  const git = options.git ?? defaultGit;
  const checkGhAuth = options.checkGhAuth ?? (() => defaultCheckGhAuth(cwd));
  const errors: PreflightError[] = [];
  const warnings: PreflightWarning[] = [];

  try {
    const status = await git(["status", "--porcelain", "--untracked-files=normal"], cwd);
    if (status.trim().length > 0) {
      errors.push({
        code: "worktree_dirty",
        message: "The working tree is not clean. Commit or stash changes before engine:run.",
        detail: status.split(/\r?\n/).filter(Boolean).slice(0, 10).join("\n"),
      });
    }
  } catch (error) {
    errors.push({
      code: "git_unavailable",
      message: "Could not inspect the working tree with git.",
      detail: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const url = (await git(["remote", "get-url", "origin"], cwd)).trim();
    if (!url) {
      throw new Error("origin has no URL");
    }
  } catch {
    errors.push({
      code: "git_remote_missing",
      message: "No origin remote is configured for this repository.",
      detail: "Add one with `git remote add origin <url>` before engine:run.",
    });
  }

  const auth = await checkGhAuth();
  if (!auth.ok) {
    errors.push({
      code: "gh_auth_missing",
      message: "GitHub CLI is not authenticated.",
      detail: `${auth.detail}\nRun \`gh auth login\` before engine:run.`,
    });
  }

  let baseRef: BaseRef | undefined;
  try {
    baseRef = await resolveBaseRef({ repoRoot: cwd, env, git });
  } catch (error) {
    errors.push({
      code: "base_ref_unresolved",
      message: "Could not resolve the base ref for the new worktree.",
      detail: error instanceof Error ? error.message : String(error),
    });
  }

  if (!baseRef) {
    return { errors, warnings };
  }

  const localHead = await tryGit(
    git,
    ["rev-parse", "--verify", `refs/heads/${baseRef.branch}^{commit}`],
    cwd,
  );
  const remoteHead = await tryGit(
    git,
    ["rev-parse", "--verify", `origin/${baseRef.branch}^{commit}`],
    cwd,
  );

  if (localHead && remoteHead && localHead !== remoteHead) {
    const mergeBase = await tryGit(git, ["merge-base", localHead, remoteHead], cwd);
    if (mergeBase === localHead) {
      errors.push({
        code: "base_branch_behind",
        message: `Local branch "${baseRef.branch}" is behind origin/${baseRef.branch}.`,
        detail: `Fast-forward the local branch before engine:run: git pull --ff-only origin ${baseRef.branch}.`,
      });
    } else if (mergeBase === remoteHead) {
      if (await aheadContainsOnlyWorkflowState(git, cwd, baseRef.branch)) {
        warnings.push({
          code: "base_branch_state_unpublished",
          message: `Workflow state on "${baseRef.branch}" has not been published to origin.`,
          detail: `The worktree starts from origin and would not see it. Publish it with: git push origin HEAD:${baseRef.branch}`,
        });
      } else {
        errors.push({
          code: "base_branch_ahead",
          message: `Local branch "${baseRef.branch}" has commits that are not on origin.`,
          detail:
            "The worktree starts from origin, so these commits would be missing from the run. Push them first, or set WORKFLOW_PUSH_STATE=always.",
        });
      }
    } else {
      errors.push({
        code: "base_branch_diverged",
        message: `Local branch "${baseRef.branch}" has diverged from origin/${baseRef.branch}.`,
        detail:
          "Reconcile the branches explicitly before engine:run; the workflow will not guess a stale base.",
      });
    }
  }

  const commit = await tryGit(git, ["rev-parse", "--verify", `${baseRef.ref}^{commit}`], cwd);
  if (commit === null) {
    errors.push({
      code: "base_ref_missing",
      message: `Base ref "${baseRef.ref}" does not point to a commit.`,
      detail: "Fetch the base branch or set BASE_REF to an existing ref.",
    });
    return { baseRef, errors, warnings };
  }

  for (const path of collectBaseRefPaths(pageSpec)) {
    const present = await tryGit(git, ["cat-file", "-e", `${baseRef.ref}:${path}`], cwd);
    if (present === null) {
      errors.push({
        code: "base_ref_path_missing",
        message: `Base ref "${baseRef.ref}" does not contain "${path}".`,
        detail: baseRefPathHint(path),
      });
    }
  }

  return { baseRef, errors, warnings };
}

import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { GitHeadlessAdapter } from "../../../src/engine/adapters/git-headless-adapter";
import {
  assertNoDependencyLink,
  isDependencyLink,
  unlinkDependencyLink,
} from "../../../src/engine/worktree/node-modules-link";

const execFileAsync = promisify(execFile);
const isWindows = process.platform === "win32";
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

async function git(cwd: string, args: string[]): Promise<void> {
  await execFileAsync("git", args, { cwd });
}

async function createRepository(): Promise<{ repo: string; worktree: string }> {
  const repo = await mkdtemp(join(tmpdir(), "worktree-cleanup-"));
  roots.push(repo);

  await git(repo, ["init"]);
  await git(repo, ["config", "user.email", "engine@example.com"]);
  await git(repo, ["config", "user.name", "Engine Test"]);
  writeFileSync(join(repo, ".gitignore"), "node_modules/\nworktrees/\n");
  writeFileSync(join(repo, "README.md"), "# fixture\n");
  await git(repo, ["add", "."]);
  await git(repo, ["commit", "-m", "init"]);

  const worktree = join(repo, "worktrees", "task-one");
  await git(repo, ["worktree", "add", "-b", "task-one", worktree]);

  return { repo, worktree };
}

function createRepositoryModules(repo: string): void {
  mkdirSync(join(repo, "node_modules", "astro"), { recursive: true });
  writeFileSync(join(repo, "node_modules", "astro", "index.js"), "module.exports = {};\n");
  writeFileSync(join(repo, "node_modules", ".package-lock.json"), "{}\n");
}

function linkWorktreeModules(worktree: string, repo: string): void {
  execFileSync("cmd", ["/c", "mklink", "/J", join(worktree, "node_modules"), join(repo, "node_modules")]);
}

describe("worktree cleanup safety", () => {
  it.skipIf(!isWindows)("removes the worktree without touching the shared dependency tree", async () => {
    const { repo, worktree } = await createRepository();
    createRepositoryModules(repo);
    linkWorktreeModules(worktree, repo);

    await unlinkDependencyLink(worktree);
    expect(isDependencyLink(join(worktree, "node_modules"))).toBe(false);

    const adapter = new GitHeadlessAdapter(repo, join(repo, "worktrees"));
    await adapter.remove(worktree);

    expect(existsSync(join(repo, "node_modules", "astro", "index.js"))).toBe(true);
    expect(existsSync(join(repo, "node_modules", ".package-lock.json"))).toBe(true);
    expect(existsSync(worktree)).toBe(false);
  });

  it.skipIf(!isWindows)("refuses to remove a worktree that still links node_modules", async () => {
    const { repo, worktree } = await createRepository();
    createRepositoryModules(repo);
    linkWorktreeModules(worktree, repo);

    const adapter = new GitHeadlessAdapter(repo, join(repo, "worktrees"));

    await expect(adapter.remove(worktree)).rejects.toThrow(/still links node_modules/);
    expect(existsSync(join(repo, "node_modules", "astro", "index.js"))).toBe(true);

    await unlinkDependencyLink(worktree);
  });

  it("accepts a worktree with a private dependency tree", async () => {
    const repo = await mkdtemp(join(tmpdir(), "worktree-cleanup-private-"));
    roots.push(repo);
    mkdirSync(join(repo, "node_modules", "astro"), { recursive: true });

    expect(() => assertNoDependencyLink(repo)).not.toThrow();
  });
});

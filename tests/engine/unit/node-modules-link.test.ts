import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  isDependencyLink,
  linkRepositoryModules,
  unlinkDependencyLink,
} from "../../../src/engine/worktree/node-modules-link";

const REQUIRED_PACKAGES = ["astro", "eslint", "playwright", "prettier", "typescript"];
const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createCheckout(name: string, lockfile: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), `node-modules-link-${name}-`));
  roots.push(root);

  await mkdir(join(root, "node_modules"), { recursive: true });
  for (const packageName of REQUIRED_PACKAGES) {
    await mkdir(join(root, "node_modules", packageName), { recursive: true });
  }
  await writeFile(join(root, "package.json"), JSON.stringify({ name: "fixture" }), "utf8");
  await writeFile(join(root, "package-lock.json"), lockfile, "utf8");

  return root;
}

async function createWorktree(lockfile: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "node-modules-link-worktree-"));
  roots.push(root);
  await writeFile(join(root, "package.json"), JSON.stringify({ name: "fixture" }), "utf8");
  await writeFile(join(root, "package-lock.json"), lockfile, "utf8");
  return root;
}

describe("repository node_modules link", () => {
  it("links a fresh worktree to the repository modules", async () => {
    const repo = await createCheckout("repo", JSON.stringify({ lockfileVersion: 3 }));
    const worktree = await createWorktree(JSON.stringify({ lockfileVersion: 3 }));

    const result = await linkRepositoryModules(worktree, repo);

    expect(result.linked).toBe(true);
    expect(isDependencyLink(join(worktree, "node_modules"))).toBe(true);
    expect(existsSync(join(worktree, "node_modules", "astro"))).toBe(true);

    await unlinkDependencyLink(worktree);
    expect(isDependencyLink(join(worktree, "node_modules"))).toBe(false);
    expect(existsSync(join(repo, "node_modules", "astro"))).toBe(true);
  });

  it("skips the link when the dependency files differ", async () => {
    const repo = await createCheckout("repo", JSON.stringify({ lockfileVersion: 3 }));
    const worktree = await createWorktree(JSON.stringify({ lockfileVersion: 2 }));

    const result = await linkRepositoryModules(worktree, repo);

    expect(result).toMatchObject({ linked: false, reason: "dependency-files-differ" });
    expect(existsSync(join(worktree, "node_modules"))).toBe(false);
  });

  it("leaves a real node_modules directory untouched", async () => {
    const repo = await createCheckout("repo", JSON.stringify({ lockfileVersion: 3 }));
    const worktree = await createWorktree(JSON.stringify({ lockfileVersion: 3 }));
    await mkdir(join(worktree, "node_modules", "astro"), { recursive: true });

    const result = await linkRepositoryModules(worktree, repo);

    expect(result).toMatchObject({ linked: false, reason: "worktree-has-modules" });

    await unlinkDependencyLink(worktree);
    expect(existsSync(join(worktree, "node_modules", "astro"))).toBe(true);
  });
});

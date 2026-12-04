import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EngineFailureError } from "../../../src/engine/failures/failure";
import {
  bootstrapWorktreeDependencies,
  resolveDependencyCommand,
  verifyDependencies,
} from "../../../src/engine/worktree/dependencies";

const REQUIRED_PACKAGES = ["astro", "eslint", "playwright", "prettier", "typescript"];

async function createWorktree(lockfile: boolean): Promise<string> {
  const worktree = await mkdtemp(join(tmpdir(), "worktree-dependencies-"));

  await writeFile(join(worktree, "package.json"), JSON.stringify({ name: "fixture" }));
  if (lockfile) {
    await writeFile(join(worktree, "package-lock.json"), JSON.stringify({ lockfileVersion: 3 }));
  }

  return worktree;
}

async function installRequiredPackages(worktree: string): Promise<void> {
  for (const name of REQUIRED_PACKAGES) {
    await mkdir(join(worktree, "node_modules", name), { recursive: true });
  }
}

const worktrees: string[] = [];

afterEach(async () => {
  await Promise.all(worktrees.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("worktree dependency bootstrap", () => {
  it("uses npm ci when the worktree has a lockfile", async () => {
    const worktree = await createWorktree(true);
    worktrees.push(worktree);

    expect(resolveDependencyCommand(worktree)).toEqual({
      command: "npm",
      args: ["ci", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
    });
  });

  it("uses npm install when the worktree already has node_modules", async () => {
    const worktree = await createWorktree(true);
    worktrees.push(worktree);
    await mkdir(join(worktree, "node_modules"), { recursive: true });

    expect(resolveDependencyCommand(worktree)).toEqual({
      command: "npm",
      args: ["install", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
    });
  });

  it("uses npm install when the worktree has no lockfile", async () => {
    const worktree = await createWorktree(false);
    worktrees.push(worktree);

    expect(resolveDependencyCommand(worktree)).toEqual({
      command: "npm",
      args: ["install", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
    });
  });

  it("runs the resolved command and verifies the dependency tree", async () => {
    const worktree = await createWorktree(true);
    worktrees.push(worktree);

    const calls: Array<{ command: string; args: string[]; cwd: string }> = [];
    const command = await bootstrapWorktreeDependencies(worktree, async (bin, args, options) => {
      calls.push({ command: bin, args, cwd: options.cwd });
      await installRequiredPackages(worktree);
    });

    expect(command.args[0]).toBe("ci");
    expect(calls).toEqual([
      {
        command: "npm",
        args: ["ci", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
        cwd: worktree,
      },
    ]);
  });

  it("reports an engine failure when the install command fails", async () => {
    const worktree = await createWorktree(true);
    worktrees.push(worktree);

    await expect(
      bootstrapWorktreeDependencies(worktree, async () => {
        throw new Error("npm ERR! exited with code 1");
      }),
    ).rejects.toMatchObject({
      name: "EngineFailureError",
      source: "engine",
      gate: "dependencies",
      command: "npm ci --no-audit --no-fund --include=dev --prefer-offline",
    });
  });

  it("reports an engine failure when required packages are missing", () => {
    const worktree = "C:/definitely-missing-worktree";

    expect(() => verifyDependencies(worktree)).toThrow(EngineFailureError);
  });

  it("reports an engine failure when a declared dependency is missing", async () => {
    const worktree = await createWorktree(true);
    worktrees.push(worktree);
    await writeFile(
      join(worktree, "package.json"),
      JSON.stringify({ name: "fixture", dependencies: { "@sanity/client": "^3.0.0" } }),
      "utf8",
    );
    await installRequiredPackages(worktree);

    expect(() => verifyDependencies(worktree)).toThrowError(/@sanity\/client/);
  });
});

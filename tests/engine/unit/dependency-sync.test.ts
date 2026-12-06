import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EngineFailureError } from "../../../src/engine/failures/failure";
import {
  dependencyFilesHash,
  readDependencyStamp,
} from "../../../src/engine/worktree/dependency-state";
import { syncRepositoryDependencies } from "../../../src/engine/worktree/dependency-sync";

const REQUIRED_PACKAGES = ["astro", "eslint", "playwright", "prettier", "typescript"];
const roots: string[] = [];

const LOCKFILE = JSON.stringify({
  lockfileVersion: 3,
  packages: { "": { name: "fixture" } },
});

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createRepository(
  options: { lockfile?: boolean; install?: boolean } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "dependency-sync-"));
  roots.push(root);

  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ name: "fixture", dependencies: { astro: "^7.4.2" } }),
    "utf8",
  );
  if (options.lockfile !== false) {
    await writeFile(join(root, "package-lock.json"), LOCKFILE, "utf8");
  }

  if (options.install !== false) await installPackages(root);
  return root;
}

async function installPackages(root: string): Promise<void> {
  for (const name of REQUIRED_PACKAGES) {
    await mkdir(join(root, "node_modules", name), { recursive: true });
  }
  await writeFile(join(root, "node_modules", ".package-lock.json"), LOCKFILE, "utf8");
}

async function markLockfileNewer(root: string): Promise<void> {
  const future = new Date(Date.now() + 60_000);
  await utimes(join(root, "package-lock.json"), future, future);
}

describe("repository dependency sync", () => {
  it("skips the install when the tree is current", async () => {
    const root = await createRepository();
    const calls: string[][] = [];

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async (_command, args) => {
        calls.push(args);
      },
      log: () => undefined,
    });

    expect(result).toEqual({ synced: false, reason: "up-to-date" });
    expect(calls).toEqual([]);
  });

  it("skips the install when the repository has no lockfile", async () => {
    const root = await createRepository({ lockfile: false });

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async () => undefined,
      log: () => undefined,
    });

    expect(result).toEqual({ synced: false, reason: "no-lockfile" });
  });

  it("rebuilds the tree when the lockfile moved after the last install", async () => {
    const root = await createRepository();
    await markLockfileNewer(root);
    const calls: Array<{ command: string; args: string[]; cwd: string }> = [];

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async (command, args, options) => {
        calls.push({ command, args, cwd: options.cwd });
        await installPackages(root);
      },
      log: () => undefined,
    });

    expect(result).toMatchObject({
      synced: true,
      command: "npm install --no-audit --no-fund --include=dev --prefer-offline",
    });
    expect(calls).toEqual([
      {
        command: "npm",
        args: ["install", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
        cwd: root,
      },
    ]);
    expect(readDependencyStamp(root)).toMatchObject({ hash: dependencyFilesHash(root) });
  });

  it("rebuilds the tree when a declared dependency is missing", async () => {
    const root = await createRepository();
    await rm(join(root, "node_modules", "astro"), { recursive: true, force: true });
    let installed = false;

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async () => {
        installed = true;
        await installPackages(root);
      },
      log: () => undefined,
    });

    expect(result.synced).toBe(true);
    expect(installed).toBe(true);
  });

  it("reports an engine failure when npm install fails", async () => {
    const root = await createRepository();
    await markLockfileNewer(root);

    await expect(
      syncRepositoryDependencies({
        repoRoot: root,
        executor: async () => {
          throw new Error("npm ERR! exited with code 1");
        },
        log: () => undefined,
      }),
    ).rejects.toMatchObject({
      name: "EngineFailureError",
      source: "engine",
      gate: "dependencies",
      command: "npm install --no-audit --no-fund --include=dev --prefer-offline",
    });

    await expect(
      syncRepositoryDependencies({
        repoRoot: root,
        executor: async () => {
          throw new Error("npm ERR! exited with code 1");
        },
        log: () => undefined,
      }),
    ).rejects.toBeInstanceOf(EngineFailureError);
  });

  it("uses npm ci when node_modules is absent and a lockfile exists", async () => {
    const root = await createRepository({ install: false });
    const calls: string[][] = [];

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async (_command, args) => {
        calls.push(args);
        await installPackages(root);
      },
      log: () => undefined,
    });

    expect(result).toMatchObject({
      synced: true,
      command: "npm ci --no-audit --no-fund --include=dev --prefer-offline",
    });
    expect(calls).toEqual([["ci", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"]]);
  });

  it("retries with the online registry after a registry failure", async () => {
    const root = await createRepository();
    await markLockfileNewer(root);
    const calls: string[][] = [];

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async (_command, args) => {
        calls.push(args);
        if (calls.length === 1) {
          throw new Error("npm error code ETARGET\nNo matching version found for vite@8.4.1.");
        }
        await installPackages(root);
      },
      log: () => undefined,
    });

    expect(result).toMatchObject({
      synced: true,
      command: "npm install --no-audit --no-fund --include=dev --prefer-online",
    });
    expect(calls).toEqual([
      ["install", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
      ["install", "--no-audit", "--no-fund", "--include=dev", "--prefer-online"],
    ]);
  });

  it("switches from npm ci to npm install when the tree is locked", async () => {
    const root = await createRepository({ install: false });
    const calls: string[][] = [];

    const result = await syncRepositoryDependencies({
      repoRoot: root,
      executor: async (_command, args) => {
        calls.push(args);
        if (args[0] === "ci") {
          throw new Error(
            "EPERM: operation not permitted, unlink node_modules/@astrojs/compiler-binding/astro.node",
          );
        }
        await installPackages(root);
      },
      log: () => undefined,
    });

    expect(result).toMatchObject({
      synced: true,
      command: "npm install --no-audit --no-fund --include=dev --prefer-offline",
    });
    expect(calls).toEqual([
      ["ci", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
      ["install", "--no-audit", "--no-fund", "--include=dev", "--prefer-offline"],
    ]);
  });
});

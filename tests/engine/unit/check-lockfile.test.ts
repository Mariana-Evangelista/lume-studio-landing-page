import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkLockfile } from "../../../scripts/checks/check-lockfile";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

type Fixture = {
  manifest: Record<string, unknown>;
  lockRoot: Record<string, unknown>;
  installed?: string[];
};

async function createRoot(fixture: Fixture): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "check-lockfile-"));
  roots.push(root);

  const packages: Record<string, unknown> = { "": fixture.lockRoot };
  const lockedNames = fixture.installed ?? [
    ...Object.keys((fixture.lockRoot.dependencies ?? {}) as object),
    ...Object.keys((fixture.lockRoot.devDependencies ?? {}) as object),
  ];
  for (const name of lockedNames) {
    packages[`node_modules/${name}`] = { version: "1.0.0" };
  }

  await writeFile(join(root, "package.json"), JSON.stringify(fixture.manifest), "utf8");
  await writeFile(
    join(root, "package-lock.json"),
    JSON.stringify({ lockfileVersion: 3, packages }),
    "utf8",
  );

  return root;
}

describe("lockfile check", () => {
  it("passes when the manifest and lockfile agree", async () => {
    const root = await createRoot({
      manifest: { dependencies: { astro: "^7.4.2" }, devDependencies: { vitest: "^5.0.5" } },
      lockRoot: {
        dependencies: { astro: "^7.4.2" },
        devDependencies: { vitest: "^5.0.5" },
      },
    });

    const result = await checkLockfile({ root });

    expect(result).toMatchObject({ success: true, violations: [] });
  });

  it("reports a dependency that is missing from the lockfile", async () => {
    const root = await createRoot({
      manifest: { dependencies: { astro: "^7.4.2", zod: "^4.6.7" } },
      lockRoot: { dependencies: { astro: "^7.4.2" } },
    });

    const result = await checkLockfile({ root });

    expect(result.success).toBe(false);
    expect(result.violations).toEqual([
      { name: "zod", kind: "dependencies", problem: "missing-in-lock", manifest: "^4.6.7" },
    ]);
  });

  it("reports a lockfile entry that is missing from the manifest", async () => {
    const root = await createRoot({
      manifest: { dependencies: { astro: "^7.4.2" } },
      lockRoot: { dependencies: { astro: "^7.4.2", "left-pad": "^1.3.0" } },
    });

    const result = await checkLockfile({ root });

    expect(result.violations).toEqual([
      { name: "left-pad", kind: "dependencies", problem: "extra-in-lock", lock: "^1.3.0" },
    ]);
  });

  it("reports a range mismatch between the manifest and the lockfile", async () => {
    const root = await createRoot({
      manifest: { dependencies: { astro: "^7.4.2" } },
      lockRoot: { dependencies: { astro: "^6.0.0" } },
    });

    const result = await checkLockfile({ root });

    expect(result.violations).toEqual([
      {
        name: "astro",
        kind: "dependencies",
        problem: "range-mismatch",
        manifest: "^7.4.2",
        lock: "^6.0.0",
      },
    ]);
  });

  it("reports a declared dependency without an installed lockfile entry", async () => {
    const root = await createRoot({
      manifest: { dependencies: { astro: "^7.4.2" } },
      lockRoot: { dependencies: { astro: "^7.4.2" } },
      installed: [],
    });

    const result = await checkLockfile({ root });

    expect(result.violations).toEqual([
      { name: "astro", kind: "dependencies", problem: "missing-install-entry" },
    ]);
  });

  it("fails when a dependency file is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "check-lockfile-missing-"));
    roots.push(root);

    await expect(checkLockfile({ root })).rejects.toThrow(/package\.json/);
  });
});

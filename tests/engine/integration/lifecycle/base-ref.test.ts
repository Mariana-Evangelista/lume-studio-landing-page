import { afterEach, describe, expect, it } from "vitest";
import { normalizeBranchName, resolveBaseRef } from "../../../../src/engine/git/base-ref";
import { createTempRepo, setOriginHead, setRemoteRef, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];

afterEach(async () => {
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

async function repo(branch = "main"): Promise<TempRepo> {
  const created = await createTempRepo(branch);
  repos.push(created);
  return created;
}

describe("resolveBaseRef", () => {
  it("prefers BASE_REF over origin/HEAD", async () => {
    const { root } = await repo();
    await setRemoteRef(root, "main");
    await setOriginHead(root, "main");

    const base = await resolveBaseRef({
      repoRoot: root,
      env: { BASE_REF: "origin/develop" },
    });

    expect(base).toEqual({
      ref: "origin/develop",
      branch: "develop",
      source: "env",
    });
  });

  it("maps a local BASE_REF to its origin branch", async () => {
    const { root } = await repo();
    await setRemoteRef(root, "main");

    const base = await resolveBaseRef({
      repoRoot: root,
      env: { BASE_REF: "main" },
    });

    expect(base).toEqual({
      ref: "origin/main",
      branch: "main",
      source: "remote",
    });
  });

  it("uses origin/HEAD when it is a symbolic ref", async () => {
    const { root } = await repo();
    await setRemoteRef(root, "main");
    await setOriginHead(root, "main");

    const base = await resolveBaseRef({ repoRoot: root, env: {} });

    expect(base).toEqual({
      ref: "origin/main",
      branch: "main",
      source: "origin-head",
    });
  });

  it("falls back to origin/master when origin/HEAD is missing", async () => {
    const { root } = await repo("master");
    await setRemoteRef(root, "master");

    const base = await resolveBaseRef({ repoRoot: root, env: {} });

    expect(base).toEqual({
      ref: "origin/master",
      branch: "master",
      source: "remote",
    });
  });

  it("falls back to a local main branch", async () => {
    const { root } = await repo("main");

    const base = await resolveBaseRef({ repoRoot: root, env: {} });

    expect(base).toEqual({
      ref: "main",
      branch: "main",
      source: "local",
    });
  });

  it("fails clearly when no base ref can be resolved", async () => {
    const { root } = await repo("feature");

    await expect(resolveBaseRef({ repoRoot: root, env: {} })).rejects.toThrow(
      /Unable to resolve the base ref/i,
    );
  });

  it("normalizes remote and refs prefixes", () => {
    expect(normalizeBranchName("origin/main")).toBe("main");
    expect(normalizeBranchName("refs/remotes/origin/master")).toBe("master");
    expect(normalizeBranchName("refs/heads/develop")).toBe("develop");
    expect(normalizeBranchName("main")).toBe("main");
  });
});

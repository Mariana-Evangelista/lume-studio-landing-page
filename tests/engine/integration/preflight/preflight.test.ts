import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runEnginePreflight } from "../../../../src/engine/preflight/run-preflight";
import type { GhAuthCheck } from "../../../../src/engine/preflight/types";
import { commitAll, createTempRepo, git, type TempRepo } from "../lifecycle/helpers";

const PROTOTYPE_FIXTURE = join(__dirname, "../../fixtures/prototype");
const SINGLE_LOCALE_SPEC = join(__dirname, "../../fixtures/page-spec-v2/valid-single-locale.json");
const REMOTE_URL = "https://example.com/acme-saas.git";

const ghAuthenticated: GhAuthCheck = async () => ({
  ok: true,
  detail: "Logged in to github.com",
});

const repos: TempRepo[] = [];

afterEach(async () => {
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

async function createRepo(branch = "main"): Promise<TempRepo> {
  const repo = await createTempRepo(branch);
  repos.push(repo);
  return repo;
}

async function addOrigin(root: string): Promise<void> {
  await git(root, ["remote", "add", "origin", REMOTE_URL]);
}

async function installPrototype(root: string): Promise<void> {
  await cp(PROTOTYPE_FIXTURE, join(root, "prototype"), { recursive: true });
}

async function installBrandAssets(root: string): Promise<void> {
  await mkdir(join(root, "public"), { recursive: true });
  for (const file of ["favicon.ico", "favicon.svg", "og.png"]) {
    await writeFile(join(root, "public", file), "", "utf8");
  }
}

async function installSpec(
  root: string,
  transform?: (spec: Record<string, unknown>) => void,
): Promise<void> {
  const spec = JSON.parse(await readFile(SINGLE_LOCALE_SPEC, "utf8")) as Record<string, unknown>;
  transform?.(spec);
  await writeFile(join(root, "page-spec.json"), JSON.stringify(spec, null, 2));
}

async function createValidRepo(options: { remote?: boolean } = {}): Promise<TempRepo> {
  const repo = await createRepo();
  await installPrototype(repo.root);
  await installBrandAssets(repo.root);
  await installSpec(repo.root);
  if (options.remote !== false) {
    await addOrigin(repo.root);
  }
  await commitAll(repo.root, "valid fixture");
  return repo;
}

async function pointOriginAt(root: string, sha: string): Promise<void> {
  await git(root, ["update-ref", "refs/remotes/origin/main", sha]);
}

async function commitWorkflowState(root: string): Promise<void> {
  const changeDir = join(root, "openspec", "changes", "demo");
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.json"), '{"changeId":"demo","tasks":[]}\n');
  await writeFile(join(changeDir, "tasks.md"), "- [ ] demo\n");
  await commitAll(root, "workflow state");
}

describe("runEnginePreflight", () => {
  it("accepts a clean repository with a valid spec and prototype", async () => {
    const repo = await createValidRepo();

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.pageSpec.project.id).toBe("acme-saas");
    expect(result.baseRef).toEqual({
      ref: "main",
      branch: "main",
      source: "local",
    });
  });

  it("fails on an invalid PageSpec before touching the repository", async () => {
    const repo = await createRepo();
    await installPrototype(repo.root);
    await writeFile(join(repo.root, "page-spec.json"), '{"schemaVersion":2}');
    await addOrigin(repo.root);
    await commitAll(repo.root, "invalid spec");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "page_spec_invalid")).toBe(true);
  });

  it("reports a missing prototype copy file", async () => {
    const repo = await createRepo();
    await installPrototype(repo.root);
    await rm(join(repo.root, "prototype", "copy.json"));
    await installSpec(repo.root);
    await addOrigin(repo.root);
    await commitAll(repo.root, "missing copy");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const packageError = result.errors.find((error) => error.code === "prototype_package_invalid");
    expect(packageError?.detail).toContain("copy_missing");
  });

  it("requires copy for every project locale", async () => {
    const repo = await createRepo();
    await installPrototype(repo.root);
    await writeFile(
      join(repo.root, "prototype", "copy.json"),
      JSON.stringify({ en: { hero: { headline: "Hello" } } }),
    );
    await installSpec(repo.root, (spec) => {
      spec.project = {
        ...(spec.project as Record<string, unknown>),
        locales: ["en", "pt-br"],
      };
      spec.acceptance = {
        ...(spec.acceptance as Record<string, unknown>),
        routes: ["/", "/pt-br/"],
      };
    });
    await addOrigin(repo.root);
    await commitAll(repo.root, "missing locale copy");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "copy_locale_missing")).toBe(true);
  });

  it("rejects a dirty working tree", async () => {
    const repo = await createValidRepo();
    await writeFile(join(repo.root, "notes.txt"), "uncommitted\n");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "worktree_dirty")).toBe(true);
  });

  it("requires an origin remote", async () => {
    const repo = await createValidRepo({ remote: false });

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "git_remote_missing")).toBe(true);
  });

  it("requires an authenticated GitHub CLI", async () => {
    const repo = await createValidRepo();

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: async () => ({ ok: false, detail: "not logged in" }),
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "gh_auth_missing")).toBe(true);
  });

  it("fails when the local base branch is behind origin", async () => {
    const repo = await createValidRepo();
    const localBase = await git(repo.root, ["rev-parse", "HEAD"]);
    await writeFile(join(repo.root, "origin-ahead.txt"), "origin\n");
    await commitAll(repo.root, "origin ahead");
    const remoteHead = await git(repo.root, ["rev-parse", "HEAD"]);
    await git(repo.root, ["update-ref", "refs/remotes/origin/main", remoteHead]);
    await git(repo.root, ["reset", "--hard", localBase]);

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "base_branch_behind")).toBe(true);
  });

  it("fails when the local base branch has diverged from origin", async () => {
    const repo = await createValidRepo();
    const base = await git(repo.root, ["rev-parse", "HEAD"]);
    await writeFile(join(repo.root, "local.txt"), "local\n");
    await commitAll(repo.root, "local work");
    const localHead = await git(repo.root, ["rev-parse", "HEAD"]);
    await git(repo.root, ["reset", "--hard", base]);
    await writeFile(join(repo.root, "remote.txt"), "remote\n");
    await commitAll(repo.root, "remote work");
    const remoteHead = await git(repo.root, ["rev-parse", "HEAD"]);
    await git(repo.root, ["update-ref", "refs/remotes/origin/main", remoteHead]);
    await git(repo.root, ["reset", "--hard", localHead]);

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "base_branch_diverged")).toBe(true);
  });

  it("warns when only workflow state is ahead of origin", async () => {
    const repo = await createValidRepo();
    const base = await git(repo.root, ["rev-parse", "HEAD"]);
    await pointOriginAt(repo.root, base);
    await commitWorkflowState(repo.root);

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(
      result.warnings.some((warning) => warning.code === "base_branch_state_unpublished"),
    ).toBe(true);
  });

  it("fails when code is ahead of origin", async () => {
    const repo = await createValidRepo();
    const base = await git(repo.root, ["rev-parse", "HEAD"]);
    await pointOriginAt(repo.root, base);
    await writeFile(join(repo.root, "notes.txt"), "local code\n");
    await commitAll(repo.root, "local code");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "base_branch_ahead")).toBe(true);
  });

  it("fails when workflow state and code are both ahead of origin", async () => {
    const repo = await createValidRepo();
    const base = await git(repo.root, ["rev-parse", "HEAD"]);
    await pointOriginAt(repo.root, base);
    await commitWorkflowState(repo.root);
    await writeFile(join(repo.root, "notes.txt"), "local code\n");
    await commitAll(repo.root, "local code");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "base_branch_ahead")).toBe(true);
  });

  it("fails when the base ref cannot be resolved", async () => {
    const repo = await createRepo("feature");
    await installPrototype(repo.root);
    await installSpec(repo.root);
    await addOrigin(repo.root);
    await commitAll(repo.root, "no main branch");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: {},
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.errors.some((error) => error.code === "base_ref_unresolved")).toBe(true);
  });

  it("fails when page-spec.json is missing from the base ref", async () => {
    const repo = await createRepo();
    await installPrototype(repo.root);
    await addOrigin(repo.root);
    await commitAll(repo.root, "prototype only");
    await git(repo.root, ["branch", "release"]);
    await installSpec(repo.root);
    await commitAll(repo.root, "spec on main");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: { BASE_REF: "release" },
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.errors.some(
        (error) =>
          error.code === "base_ref_path_missing" && error.message.includes("page-spec.json"),
      ),
    ).toBe(true);
  });

  it("fails when prototype paths are missing from the base ref", async () => {
    const repo = await createRepo();
    await installSpec(repo.root);
    await addOrigin(repo.root);
    await commitAll(repo.root, "spec only");
    await git(repo.root, ["branch", "release"]);
    await installPrototype(repo.root);
    await commitAll(repo.root, "prototype on main");

    const result = await runEnginePreflight({
      cwd: repo.root,
      env: { BASE_REF: "release" },
      checkGhAuth: ghAuthenticated,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(
      result.errors.some(
        (error) => error.code === "base_ref_path_missing" && error.message.includes("prototype"),
      ),
    ).toBe(true);
  });
});

import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { publishBaseBranch } from "../../../../src/engine/git/publish-base-branch";
import {
  commitAll,
  createBareRemote,
  createTempRepo,
  git,
  type TempRepo,
} from "../lifecycle/helpers";

const execFileAsync = promisify(execFile);
const repos: TempRepo[] = [];

afterEach(async () => {
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

async function createRepoWithRemote(): Promise<{ repo: TempRepo; remote: TempRepo }> {
  const repo = await createTempRepo("main");
  const remote = await createBareRemote();
  repos.push(repo, remote);

  await git(repo.root, ["remote", "add", "origin", remote.root]);
  await git(repo.root, ["push", "-u", "origin", "main"]);

  return { repo, remote };
}

async function commitState(root: string): Promise<void> {
  const changeDir = join(root, "openspec", "changes", "demo");
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.json"), '{"changeId":"demo","tasks":[]}\n');
  await writeFile(join(changeDir, "tasks.md"), "- [ ] demo\n");
  await commitAll(root, "chore(workflow): plan demo");
}

describe("publishBaseBranch", () => {
  it("pushes workflow state commits", async () => {
    const { repo, remote } = await createRepoWithRemote();
    await commitState(repo.root);

    const result = await publishBaseBranch({
      repoRoot: repo.root,
      branch: "main",
      env: {},
    });

    expect(result.pushed).toBe(true);
    expect(await git(remote.root, ["rev-parse", "refs/heads/main"])).toBe(
      await git(repo.root, ["rev-parse", "HEAD"]),
    );
  });

  it("skips commits that change product files", async () => {
    const { repo } = await createRepoWithRemote();
    await writeFile(join(repo.root, "notes.txt"), "local code\n");
    await commitAll(repo.root, "local code");

    const result = await publishBaseBranch({
      repoRoot: repo.root,
      branch: "main",
      env: {},
    });

    expect(result.pushed).toBe(false);
    expect(result.reason).toBe("non-workflow-commits");
    expect(result.detail).toContain("notes.txt");
  });

  it("publishes product commits in always mode", async () => {
    const { repo } = await createRepoWithRemote();
    await writeFile(join(repo.root, "notes.txt"), "local code\n");
    await commitAll(repo.root, "local code");

    const result = await publishBaseBranch({
      repoRoot: repo.root,
      branch: "main",
      env: { WORKFLOW_PUSH_STATE: "always" },
    });

    expect(result.pushed).toBe(true);
  });

  it("skips when the checked out branch is not the base branch", async () => {
    const { repo } = await createRepoWithRemote();
    await git(repo.root, ["checkout", "-b", "feature"]);
    await commitState(repo.root);

    const result = await publishBaseBranch({
      repoRoot: repo.root,
      branch: "main",
      env: {},
    });

    expect(result.pushed).toBe(false);
    expect(result.reason).toBe("branch-mismatch");
  });

  it("is disabled by WORKFLOW_PUSH_STATE=false", async () => {
    const { repo } = await createRepoWithRemote();
    await commitState(repo.root);

    const result = await publishBaseBranch({
      repoRoot: repo.root,
      branch: "main",
      env: { WORKFLOW_PUSH_STATE: "false" },
    });

    expect(result).toEqual({ pushed: false, reason: "disabled" });
  });

  it("reports a rejected push without throwing", async () => {
    const { repo, remote } = await createRepoWithRemote();
    const cloneRoot = await mkdtemp(join(tmpdir(), "workflow-clone-"));
    const clone: TempRepo = {
      root: cloneRoot,
      cleanup: async () => {
        await rm(cloneRoot, { recursive: true, force: true, maxRetries: 3 });
      },
    };
    repos.push(clone);

    await execFileAsync("git", ["clone", "-b", "main", remote.root, "."], { cwd: cloneRoot });
    await git(cloneRoot, ["config", "user.email", "test@example.com"]);
    await git(cloneRoot, ["config", "user.name", "Workflow Test"]);
    await writeFile(join(cloneRoot, "remote.txt"), "remote\n");
    await commitAll(cloneRoot, "remote work");
    await git(cloneRoot, ["push", "origin", "main"]);

    await commitState(repo.root);
    const result = await publishBaseBranch({
      repoRoot: repo.root,
      branch: "main",
      env: {},
    });

    expect(result.pushed).toBe(false);
    expect(result.reason).toBe("push-failed");
  });
});

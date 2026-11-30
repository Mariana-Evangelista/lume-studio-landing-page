import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { publishWorktreeBranch } from "../../../../src/engine/git/publish-worktree-branch";
import {
  commitAll,
  createBareRemote,
  createTempRepo,
  git,
  type TempRepo,
} from "../lifecycle/helpers";

const repos: TempRepo[] = [];
const extraPaths: string[] = [];

afterEach(async () => {
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
  await Promise.all(
    extraPaths.splice(0).map((path) => rm(path, { recursive: true, force: true, maxRetries: 3 })),
  );
});

async function createRepoWithRemote(): Promise<{ repo: TempRepo; remote: TempRepo }> {
  const repo = await createTempRepo("main");
  const remote = await createBareRemote();
  repos.push(repo, remote);

  await git(repo.root, ["remote", "add", "origin", remote.root]);
  await git(repo.root, ["push", "-u", "origin", "main"]);

  return { repo, remote };
}

describe("publishWorktreeBranch", () => {
  it("pushes the branch and sets its upstream", async () => {
    const { repo, remote } = await createRepoWithRemote();
    await writeFile(join(repo.root, "section.txt"), "visit details\n");
    await commitAll(repo.root, "feat(11): attempt 1");

    const result = await publishWorktreeBranch({
      worktreePath: repo.root,
      branch: "main",
    });

    expect(result.pushed).toBe(true);
    expect(await git(remote.root, ["rev-parse", "refs/heads/main"])).toBe(
      await git(repo.root, ["rev-parse", "HEAD"]),
    );
  });

  it("reports up-to-date without rewriting the remote", async () => {
    const { repo } = await createRepoWithRemote();
    await writeFile(join(repo.root, "section.txt"), "visit details\n");
    await commitAll(repo.root, "feat(11): attempt 1");
    await publishWorktreeBranch({ worktreePath: repo.root, branch: "main" });

    const result = await publishWorktreeBranch({
      worktreePath: repo.root,
      branch: "main",
    });

    expect(result).toEqual({ pushed: false, reason: "up-to-date" });
  });

  it("refuses to publish from another branch", async () => {
    const { repo } = await createRepoWithRemote();

    const result = await publishWorktreeBranch({
      worktreePath: repo.root,
      branch: "lp/demo/01",
    });

    expect(result.pushed).toBe(false);
    expect(result.reason).toBe("branch-mismatch");
    expect(result.detail).toBe("main");
  });

  it("returns push-failed when the remote moved ahead", async () => {
    const { repo, remote } = await createRepoWithRemote();
    const clonePath = await mkdtemp(join(tmpdir(), "workflow-clone-"));
    extraPaths.push(clonePath);
    await git(process.cwd(), ["clone", "-b", "main", remote.root, clonePath]);
    await git(clonePath, ["config", "user.email", "other@example.com"]);
    await git(clonePath, ["config", "user.name", "Other Writer"]);
    await writeFile(join(clonePath, "remote.txt"), "remote work\n");
    await commitAll(clonePath, "remote work");
    await git(clonePath, ["push", "origin", "main"]);

    await writeFile(join(repo.root, "local.txt"), "local work\n");
    await commitAll(repo.root, "local work");

    const result = await publishWorktreeBranch({
      worktreePath: repo.root,
      branch: "main",
    });

    expect(result.pushed).toBe(false);
    expect(result.reason).toBe("push-failed");
  });
});

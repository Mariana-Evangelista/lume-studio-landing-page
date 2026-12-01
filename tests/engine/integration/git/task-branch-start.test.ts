import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  resolveTaskBranchStart,
  type PullRequestSummary,
} from "../../../../src/engine/git/task-branch-start";
import {
  commitAll,
  createBareRemote,
  createTempRepo,
  git,
  type TempRepo,
} from "../lifecycle/helpers";

const repos: TempRepo[] = [];
const branch = "lp/demo/01-foundation";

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

async function pushTaskBranch(root: string, commits = 1): Promise<void> {
  await git(root, ["checkout", "-b", branch]);
  for (let index = 0; index < commits; index += 1) {
    await writeFile(join(root, `attempt-${index}.txt`), "work\n");
    await commitAll(root, `feat(01): attempt ${index + 1}`);
  }
  await git(root, ["push", "-u", "origin", branch]);
  await git(root, ["checkout", "main"]);
}

function pullRequests(
  state: PullRequestSummary["state"],
  headRefOid = "a".repeat(40),
): PullRequestSummary[] {
  return [{ number: 42, state, url: "https://example.test/pr/42", headRefOid }];
}

describe("resolveTaskBranchStart", () => {
  it("uses the base ref when the remote branch does not exist", async () => {
    const { repo } = await createRepoWithRemote();

    const start = await resolveTaskBranchStart({
      repoRoot: repo.root,
      branch,
      baseRef: "origin/main",
    });

    expect(start).toEqual({ ref: "origin/main", reused: false, ahead: 0 });
  });

  it("reuses an unpublished remote branch with commits", async () => {
    const { repo } = await createRepoWithRemote();
    await pushTaskBranch(repo.root, 1);

    const start = await resolveTaskBranchStart({
      repoRoot: repo.root,
      branch,
      baseRef: "origin/main",
      listPullRequests: async () => [],
    });

    expect(start).toEqual({ ref: `origin/${branch}`, reused: true, ahead: 1 });
  });

  it("rejects a branch with an open pull request", async () => {
    const { repo } = await createRepoWithRemote();
    await pushTaskBranch(repo.root);

    await expect(
      resolveTaskBranchStart({
        repoRoot: repo.root,
        branch,
        baseRef: "origin/main",
        listPullRequests: async () => pullRequests("OPEN"),
      }),
    ).rejects.toThrow(/open pull request #42/);
  });

  it("rejects a branch already merged", async () => {
    const { repo } = await createRepoWithRemote();
    await pushTaskBranch(repo.root);
    const remoteTip = await git(repo.root, ["rev-parse", `origin/${branch}`]);

    await expect(
      resolveTaskBranchStart({
        repoRoot: repo.root,
        branch,
        baseRef: "origin/main",
        listPullRequests: async () => pullRequests("MERGED", remoteTip),
      }),
    ).rejects.toThrow(/already merged in pull request #42/);
  });

  it("reuses a recreated branch when the merged pull request points at an older head", async () => {
    const { repo } = await createRepoWithRemote();
    await pushTaskBranch(repo.root, 1);

    const start = await resolveTaskBranchStart({
      repoRoot: repo.root,
      branch,
      baseRef: "origin/main",
      listPullRequests: async () => pullRequests("MERGED", "b".repeat(40)),
    });

    expect(start).toEqual({ ref: `origin/${branch}`, reused: true, ahead: 1 });
  });

  it("removes a stale remote branch with no commits ahead", async () => {
    const { repo, remote } = await createRepoWithRemote();
    await git(repo.root, ["push", "origin", "main:refs/heads/" + branch]);

    const start = await resolveTaskBranchStart({
      repoRoot: repo.root,
      branch,
      baseRef: "origin/main",
      listPullRequests: async () => [],
    });

    expect(start).toEqual({ ref: "origin/main", reused: false, ahead: 0 });
    expect(await git(remote.root, ["for-each-ref", `refs/heads/${branch}`])).toBe("");
  });

  it("skips remote inspection for a commit base", async () => {
    const { repo } = await createRepoWithRemote();
    await pushTaskBranch(repo.root);

    const start = await resolveTaskBranchStart({
      repoRoot: repo.root,
      branch,
      baseRef: "abc1234",
      isCommitBase: true,
      listPullRequests: async () => {
        throw new Error("should not be called");
      },
    });

    expect(start).toEqual({ ref: "abc1234", reused: false, ahead: 0 });
  });

  it("fails clearly when the pull request lookup fails", async () => {
    const { repo } = await createRepoWithRemote();
    await pushTaskBranch(repo.root);

    await expect(
      resolveTaskBranchStart({
        repoRoot: repo.root,
        branch,
        baseRef: "origin/main",
        listPullRequests: async () => {
          throw new Error("gh: not authenticated");
        },
      }),
    ).rejects.toThrow(/Could not check existing pull requests/);
  });
});

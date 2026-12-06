import { afterEach, describe, expect, it } from "vitest";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { persistAndPublishArchive } from "../../../../src/mastra/workflows/tasks";
import { commitAll, createBareRemote, createTempRepo, git, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];

afterEach(async () => {
  delete process.env.WORKFLOW_PUSH_STATE;
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

async function createRepoWithRemote(): Promise<{ repo: TempRepo; remote: TempRepo }> {
  const repo = await createTempRepo("main");
  const remote = await createBareRemote();
  repos.push(repo, remote);

  await git(repo.root, ["remote", "add", "origin", remote.root]);
  await git(repo.root, ["push", "-u", "origin", "main"]);

  const changeDir = join(repo.root, "openspec", "changes", "add-demo-landing");
  await mkdir(changeDir, { recursive: true });
  await writeFile(join(changeDir, "tasks.json"), "{}\n", "utf8");
  await commitAll(repo.root, "chore(workflow): plan add-demo-landing");
  await git(repo.root, ["push", "origin", "main"]);

  return { repo, remote };
}

describe("persistAndPublishArchive", () => {
  it("commits the move from changes to archive and publishes it", async () => {
    const { repo, remote } = await createRepoWithRemote();
    const changeDir = join(repo.root, "openspec", "changes", "add-demo-landing");
    const archiveDir = join(
      repo.root,
      "openspec",
      "changes",
      "archive",
      "2026-11-30-add-demo-landing",
    );
    const specDir = join(repo.root, "openspec", "specs", "landing");

    await mkdir(join(repo.root, "openspec", "changes", "archive"), { recursive: true });
    await rename(changeDir, archiveDir);
    await mkdir(specDir, { recursive: true });
    await writeFile(join(specDir, "spec.md"), "# Landing\n", "utf8");

    await persistAndPublishArchive(repo.root, "add-demo-landing", { env: {} });

    expect(await git(repo.root, ["status", "--porcelain"])).toBe("");
    expect(await git(repo.root, ["log", "-1", "--format=%s"])).toBe(
      "chore(workflow): archive add-demo-landing [skip ci]",
    );

    const changes = await git(repo.root, ["show", "--name-status", "--format=", "HEAD"]);
    expect(changes).toContain("openspec/changes/add-demo-landing/tasks.json");
    expect(changes).toContain("openspec/changes/archive/2026-11-30-add-demo-landing/tasks.json");
    expect(changes).toContain("openspec/specs/landing/spec.md");

    const localHead = await git(repo.root, ["rev-parse", "HEAD"]);
    const remoteHead = await git(remote.root, ["rev-parse", "refs/heads/main"]);
    expect(remoteHead).toBe(localHead);
  });

  it("does not create a commit when the archive produced no changes", async () => {
    const { repo } = await createRepoWithRemote();
    const before = await git(repo.root, ["rev-list", "--count", "HEAD"]);

    await persistAndPublishArchive(repo.root, "add-demo-landing", { env: {} });

    expect(await git(repo.root, ["rev-list", "--count", "HEAD"])).toBe(before);
  });
});

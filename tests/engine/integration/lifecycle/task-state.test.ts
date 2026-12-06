import { afterEach, describe, expect, it } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  persistAndPublishTaskState,
  persistTaskState,
} from "../../../../src/mastra/workflows/tasks";
import { commitAll, createBareRemote, createTempRepo, git, type TempRepo } from "./helpers";

const repos: TempRepo[] = [];

afterEach(async () => {
  delete process.env.WORKFLOW_COMMIT_STATE;
  delete process.env.WORKFLOW_PUSH_STATE;
  await Promise.all(repos.splice(0).map((repo) => repo.cleanup()));
});

describe("persistTaskState", () => {
  it("commits only the task state files and is idempotent", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);

    const changeDir = join(temp.root, "openspec", "changes", "add-demo-landing");
    await mkdir(changeDir, { recursive: true });
    await writeFile(join(changeDir, "tasks.json"), "{}\n", "utf8");
    await writeFile(join(changeDir, "tasks.md"), "# Tasks\n", "utf8");
    await writeFile(join(temp.root, "unrelated.txt"), "do not commit\n", "utf8");

    const first = await persistTaskState(
      temp.root,
      changeDir,
      "chore(workflow): plan add-demo-landing",
    );

    expect(first.committed).toBe(true);
    expect(await git(temp.root, ["log", "-1", "--format=%s"])).toBe(
      "chore(workflow): plan add-demo-landing [skip ci]",
    );

    const committed = await git(temp.root, ["show", "--name-only", "--format=", "HEAD"]);
    expect(committed).toContain("openspec/changes/add-demo-landing/tasks.json");
    expect(committed).not.toContain("unrelated.txt");

    const second = await persistTaskState(
      temp.root,
      changeDir,
      "chore(workflow): plan add-demo-landing",
    );

    expect(second.committed).toBe(false);
    expect(second.reason).toBe("already committed");
  });

  it("treats line-ending-only changes as already committed", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);
    await git(temp.root, ["config", "core.autocrlf", "true"]);

    const changeDir = join(temp.root, "openspec", "changes", "add-demo-landing");
    await mkdir(changeDir, { recursive: true });
    await writeFile(join(changeDir, "tasks.json"), "{}\r\n", "utf8");
    await writeFile(join(changeDir, "tasks.md"), "# Tasks\r\n", "utf8");
    await writeFile(join(changeDir, ".openspec.yaml"), "schema: spec-driven\r\n", "utf8");
    await commitAll(temp.root, "chore(workflow): plan add-demo-landing");

    const before = await git(temp.root, ["rev-list", "--count", "HEAD"]);

    await writeFile(join(changeDir, "tasks.json"), "{}\n", "utf8");
    await writeFile(join(changeDir, "tasks.md"), "# Tasks\n", "utf8");
    await writeFile(join(changeDir, ".openspec.yaml"), "schema: spec-driven\n", "utf8");

    const result = await persistTaskState(
      temp.root,
      changeDir,
      "chore(workflow): start add-demo-landing",
    );

    expect(result).toEqual({ committed: false, reason: "already committed" });
    expect(await git(temp.root, ["status", "--porcelain"])).toBe("");
    expect(await git(temp.root, ["rev-list", "--count", "HEAD"])).toBe(before);
  });

  it("can be disabled", async () => {
    const temp = await createTempRepo("main");
    repos.push(temp);

    const changeDir = join(temp.root, "openspec", "changes", "add-demo-landing");
    await mkdir(changeDir, { recursive: true });
    await writeFile(join(changeDir, "tasks.json"), "{}\n", "utf8");

    process.env.WORKFLOW_COMMIT_STATE = "false";
    const result = await persistTaskState(temp.root, changeDir, "noop");

    expect(result).toEqual({ committed: false, reason: "disabled" });
  });
});

describe("persistAndPublishTaskState", () => {
  async function createRepoWithRemote(): Promise<TempRepo> {
    const repo = await createTempRepo("main");
    const remote = await createBareRemote();
    repos.push(repo, remote);
    await git(repo.root, ["remote", "add", "origin", remote.root]);
    await git(repo.root, ["push", "-u", "origin", "main"]);
    return repo;
  }

  it("commits task state and publishes it", async () => {
    const repo = await createRepoWithRemote();
    const changeDir = join(repo.root, "openspec", "changes", "add-demo-landing");
    await mkdir(changeDir, { recursive: true });
    await writeFile(join(changeDir, "tasks.json"), "{}\n", "utf8");

    const result = await persistAndPublishTaskState(
      repo.root,
      changeDir,
      "chore(workflow): plan add-demo-landing",
      { env: {} },
    );

    expect(result.committed).toBe(true);
    expect(result.pushed).toBe(true);
    expect(await git(repo.root, ["rev-parse", "origin/main"])).toBe(
      await git(repo.root, ["rev-parse", "HEAD"]),
    );
  });

  it("does not commit state on a different branch", async () => {
    const repo = await createRepoWithRemote();
    await git(repo.root, ["checkout", "-b", "feature"]);

    const changeDir = join(repo.root, "openspec", "changes", "add-demo-landing");
    await mkdir(changeDir, { recursive: true });
    await writeFile(join(changeDir, "tasks.json"), "{}\n", "utf8");

    const result = await persistAndPublishTaskState(
      repo.root,
      changeDir,
      "chore(workflow): plan add-demo-landing",
      { env: {} },
    );

    expect(result.committed).toBe(false);
    expect(result.reason).toContain("branch-mismatch");
  });
});

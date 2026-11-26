import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  commitAttemptChanges,
  getHeadSha,
  isProtectedPath,
  revertAttemptChanges,
} from "../../../src/mastra/workflows/steps/attempt-changes";

const execFileAsync = promisify(execFile);

async function git(repo: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd: repo });
  return stdout.trim();
}

function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

describe("attempt changes", () => {
  let repo: string;

  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), "attempt-changes-"));
    await git(repo, ["init"]);
    await git(repo, ["config", "user.email", "workflow@example.com"]);
    await git(repo, ["config", "user.name", "Workflow"]);
    await writeFile(join(repo, "tracked.txt"), "initial\n");
    await writeFile(join(repo, ".gitignore"), ".workflow/\n");
    await git(repo, ["add", "."]);
    await git(repo, ["commit", "-m", "initial"]);
  });

  afterEach(async () => {
    await rm(repo, { recursive: true, force: true, maxRetries: 3 });
  });

  it("commits work the builder left on disk", async () => {
    const headBefore = await getHeadSha(repo);
    await writeFile(join(repo, "page.astro"), "<main />\n");

    const result = await commitAttemptChanges(repo, headBefore, "attempt 1");

    expect(result.changedFiles).toEqual(["page.astro"]);
    expect(result.protectedFiles).toEqual([]);
    expect(result.head).not.toBe(headBefore);
    await expect(getHeadSha(repo)).resolves.toBe(result.head);
  });

  it("accepts work the builder committed itself", async () => {
    const headBefore = await getHeadSha(repo);
    await writeFile(join(repo, "page.astro"), "<main />\n");
    await git(repo, ["add", "."]);
    await git(repo, ["commit", "-m", "builder commit"]);

    const result = await commitAttemptChanges(repo, headBefore, "attempt 1");

    expect(result.changedFiles).toEqual(["page.astro"]);
    expect(result.protectedFiles).toEqual([]);
    expect(result.head).not.toBe(headBefore);
  });

  it("rejects an attempt that changed nothing", async () => {
    const headBefore = await getHeadSha(repo);

    await expect(commitAttemptChanges(repo, headBefore, "attempt 1")).rejects.toThrow(
      "produced no file changes and no commit",
    );
  });

  it("flags files owned by the workflow", async () => {
    const headBefore = await getHeadSha(repo);
    await writeFile(join(repo, "page.astro"), "<main />\n");
    await writeFile(join(repo, "page-spec.json"), "{}\n");

    const result = await commitAttemptChanges(repo, headBefore, "attempt 1");

    expect(result.protectedFiles).toEqual(["page-spec.json"]);
  });

  it("ignores the workflow-managed opencode config", async () => {
    const headBefore = await getHeadSha(repo);
    await mkdir(join(repo, ".opencode"), { recursive: true });
    await writeFile(join(repo, ".opencode", "opencode.json"), "{}\n");
    await writeFile(join(repo, "page.astro"), "<main />\n");

    const result = await commitAttemptChanges(repo, headBefore, "attempt 1");

    expect(result.changedFiles).toEqual(["page.astro"]);
    expect(result.protectedFiles).toEqual([]);
  });

  it("reverts an attempt that touched workflow-owned files", async () => {
    const headBefore = await getHeadSha(repo);
    await writeFile(join(repo, "tracked.txt"), "changed\n");
    await commitAttemptChanges(repo, headBefore, "attempt 1");

    await revertAttemptChanges(repo, headBefore);

    await expect(getHeadSha(repo)).resolves.toBe(headBefore);
    const restored = await readFile(join(repo, "tracked.txt"), "utf-8");
    expect(restored.trim()).toBe("initial");
  });

  it("removes untracked attempt work but keeps ignored workflow artifacts", async () => {
    const headBefore = await getHeadSha(repo);
    await writeFile(join(repo, "page.astro"), "<main />\n");
    await mkdir(join(repo, ".workflow"), { recursive: true });
    await writeFile(join(repo, ".workflow", "gate-errors.json"), "[]\n");

    await revertAttemptChanges(repo, headBefore);

    await expect(exists(join(repo, "page.astro"))).resolves.toBe(false);
    await expect(exists(join(repo, ".workflow", "gate-errors.json"))).resolves.toBe(true);
  });

  it("treats engine and workflow paths as protected", () => {
    expect(isProtectedPath("src/mastra/workflows/steps/gate-utils.ts")).toBe(true);
    expect(isProtectedPath("src\\engine\\registry.ts")).toBe(true);
    expect(isProtectedPath("openspec/changes/foo/tasks.md")).toBe(true);
    expect(isProtectedPath("src/components/global/index.astro")).toBe(false);
  });
});

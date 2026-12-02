import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import {
  commitAttemptChanges,
  getHeadSha,
} from "../../../../src/mastra/workflows/steps/attempt-changes";

const execFileAsync = promisify(execFile);
const repos: string[] = [];

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
}

async function createRepo(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "attempt-changes-"));
  repos.push(root);

  await git(root, ["init"]);
  await git(root, ["config", "user.email", "fixture@example.com"]);
  await git(root, ["config", "user.name", "Fixture"]);
  await writeFile(join(root, "package.json"), "{}\n", "utf8");
  await writeFile(join(root, "src.ts"), "export const value = 1;\n", "utf8");
  await git(root, ["add", "-A"]);
  await git(root, ["commit", "-m", "base"]);

  return root;
}

afterEach(async () => {
  await Promise.all(repos.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("commitAttemptChanges protected paths", () => {
  it("reports protected files the task does not own", async () => {
    const repo = await createRepo();
    const head = await getHeadSha(repo);
    await writeFile(join(repo, "package.json"), '{"name":"changed"}\n', "utf8");
    await writeFile(join(repo, "src.ts"), "export const value = 2;\n", "utf8");

    const result = await commitAttemptChanges(repo, head, "feat: attempt 1", ["src.ts"]);

    expect(result.protectedFiles).toContain("package.json");
    expect(result.changedFiles).toContain("src.ts");
    expect(result.changedFiles).not.toContain("package.json");
  });

  it("accepts protected files the task owns", async () => {
    const repo = await createRepo();
    const head = await getHeadSha(repo);
    await writeFile(join(repo, "package.json"), '{"name":"changed"}\n', "utf8");
    await writeFile(join(repo, "astro.config.mjs"), "export default {};\n", "utf8");

    const result = await commitAttemptChanges(repo, head, "feat: attempt 1", ["package.json"], {
      allowedProtected: ["package.json", "astro.config.mjs"],
    });

    expect(result.protectedFiles).toEqual([]);
    expect(result.changedFiles.sort()).toEqual(["astro.config.mjs", "package.json"]);
  });

  it("accepts a protected directory the task owns", async () => {
    const repo = await createRepo();
    const head = await getHeadSha(repo);
    await mkdir(join(repo, "scripts"), { recursive: true });
    await writeFile(join(repo, "scripts", "tool.ts"), "export const tool = 1;\n", "utf8");

    const result = await commitAttemptChanges(repo, head, "feat: attempt 1", ["scripts/tool.ts"], {
      allowedProtected: ["scripts/**"],
    });

    expect(result.protectedFiles).toEqual([]);
    expect(result.changedFiles).toContain("scripts/tool.ts");
  });
});

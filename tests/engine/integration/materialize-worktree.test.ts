import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { prepareWorktreeInputs } from "../../../scripts/design/materialize-worktree";
import { materializeFixtureSpec, writeBrandAssets } from "../fixtures/materialize";

const execFileAsync = promisify(execFile);

const prototypeFixture = join(__dirname, "../fixtures/prototype");
const worktrees: string[] = [];

async function git(worktree: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd: worktree });
  return stdout.trim();
}

async function createRepository(): Promise<string> {
  const worktree = await mkdtemp(join(tmpdir(), "materialize-integration-"));
  worktrees.push(worktree);

  await cp(prototypeFixture, join(worktree, "prototype"), { recursive: true });
  await writeBrandAssets(worktree);
  await git(worktree, ["init"]);
  await git(worktree, ["config", "user.name", "Fixture Bot"]);
  await git(worktree, ["config", "user.email", "fixture@example.com"]);
  await git(worktree, ["add", "-A"]);
  await git(worktree, ["commit", "-m", "fixture: base"]);

  return worktree;
}

afterEach(async () => {
  await Promise.all(worktrees.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("worktree input preparation", () => {
  it("materializes the generated inputs and commits them to the task branch", async () => {
    const worktree = await createRepository();
    const commands: string[] = [];

    const result = await prepareWorktreeInputs({
      worktreePath: worktree,
      pageSpec: materializeFixtureSpec(),
      runCommand: async (command) => {
        commands.push(command);
      },
    });

    expect(result.materialized).toBe(true);
    expect(result.regeneratedIcons).toBe(true);
    expect(result.committed).toBe(true);
    expect(commands).toEqual(["npm run generate:icons", "npm run check:brand-assets"]);

    expect(existsSync(join(worktree, "src/static-data/site-content.ts"))).toBe(true);
    expect(existsSync(join(worktree, "src/static-data/pages.ts"))).toBe(true);
    expect(existsSync(join(worktree, "src/config/site.ts"))).toBe(true);
    expect(existsSync(join(worktree, "src/styles/global.css"))).toBe(true);

    expect(await git(worktree, ["log", "-1", "--format=%s"])).toBe(
      "chore(worktree): materialize design inputs",
    );
    expect(await git(worktree, ["status", "--porcelain"])).toBe("");
  });

  it("is a no-op when the worktree already matches the PageSpec", async () => {
    const worktree = await createRepository();

    await prepareWorktreeInputs({
      worktreePath: worktree,
      pageSpec: materializeFixtureSpec(),
      runCommand: async () => {},
    });

    const commands: string[] = [];
    const second = await prepareWorktreeInputs({
      worktreePath: worktree,
      pageSpec: materializeFixtureSpec(),
      runCommand: async (command) => {
        commands.push(command);
      },
    });

    expect(second.materialized).toBe(false);
    expect(second.regeneratedIcons).toBe(false);
    expect(second.committed).toBe(false);
    expect(commands).toEqual(["npm run check:brand-assets"]);
    expect(await git(worktree, ["log", "-1", "--format=%s"])).toBe(
      "chore(worktree): materialize design inputs",
    );
  });
});

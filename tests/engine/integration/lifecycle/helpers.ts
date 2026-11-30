import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
}

export async function commitAll(cwd: string, message: string): Promise<void> {
  await git(cwd, ["add", "--", "."]);
  await git(cwd, [
    "-c",
    "user.email=test@example.com",
    "-c",
    "user.name=Workflow Test",
    "commit",
    "-m",
    message,
  ]);
}

export type TempRepo = {
  root: string;
  cleanup: () => Promise<void>;
};

export async function createBareRemote(): Promise<TempRepo> {
  const root = await mkdtemp(join(tmpdir(), "workflow-remote-"));
  await git(root, ["init", "--bare"]);

  return {
    root,
    cleanup: async () => {
      await rm(root, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}

export async function createTempRepo(branch = "main"): Promise<TempRepo> {
  const root = await mkdtemp(join(tmpdir(), "workflow-lifecycle-"));

  await git(root, ["init"]);
  await git(root, ["symbolic-ref", "HEAD", `refs/heads/${branch}`]);
  await git(root, ["config", "user.email", "test@example.com"]);
  await git(root, ["config", "user.name", "Workflow Test"]);
  await writeFile(join(root, "README.md"), "# fixture\n", "utf8");
  await commitAll(root, "init");

  return {
    root,
    cleanup: async () => {
      await rm(root, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}

export async function setRemoteRef(root: string, branch: string, ref = "HEAD"): Promise<void> {
  await git(root, ["update-ref", `refs/remotes/origin/${branch}`, ref]);
}

export async function setOriginHead(root: string, branch: string): Promise<void> {
  await git(root, ["symbolic-ref", "refs/remotes/origin/HEAD", `refs/remotes/origin/${branch}`]);
}

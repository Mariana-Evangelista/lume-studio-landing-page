import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { WorktreeAdapter } from "./worktree-adapter";
import { GitHeadlessAdapter } from "./git-headless-adapter";
import { OrcaAdapter } from "./orca-adapter";

const execFileAsync = promisify(execFile);

export type WorktreeAdapterKind = "git" | "orca";

export async function createWorktreeAdapter(): Promise<{
  adapter: WorktreeAdapter;
  kind: WorktreeAdapterKind;
}> {
  const useOrca = process.env.USE_ORCA === "true";

  if (!useOrca) {
    return {
      adapter: new GitHeadlessAdapter(process.cwd()),
      kind: "git",
    };
  }

  if (!(await isOrcaAvailable())) {
    throw new Error(
     "USE_ORCA=true, but the Orca CLI is not available. " +
     "Launch the Orca app and register the CLI, or remove USE_ORCA to use git worktree.",
    );
  }

  return { adapter: new OrcaAdapter(), kind: "orca" };
}

async function isOrcaAvailable(): Promise<boolean> {
  try {
    await execFileAsync("orca", ["status", "--json"]);
    return true;
  } catch {
    return false;
  }
}
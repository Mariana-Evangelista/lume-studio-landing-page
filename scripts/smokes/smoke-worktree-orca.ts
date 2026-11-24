import "dotenv/config";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { OrcaAdapter } from "../../src/engine/adapters/orca-adapter";
import { resolveBaseRef } from "../../src/engine/git/base-ref";
import { PHASE_2_BRANCH, PHASE_2_IDENTITY } from "../../tests/engine/fixtures/phase-2/identity";

const execFileAsync = promisify(execFile);

type OrcaRepoListJson = {
  ok?: boolean;
  result?: {
    repos?: Array<{ id: string; path?: string }>;
  };
};

async function resolveOrcaRepoId(): Promise<string | null> {
  if (process.env.ORCA_REPO_ID) {
    return process.env.ORCA_REPO_ID;
  }

  try {
    const { stdout } = await execFileAsync("orca", [
      "repo",
      "list",
      "--json",
    ]);

    const parsed = JSON.parse(stdout) as OrcaRepoListJson;
    const cwd = resolve(process.cwd());

    const match = parsed.result?.repos?.find((repo) => {
      if (!repo.path) return false;
      return cwd.startsWith(resolve(repo.path));
    });

    return match?.id ?? null;
  } catch {
    return null;
  }
}

const repoId = await resolveOrcaRepoId();

if (!repoId) {
  console.warn("⏭  Orca does not have a registered repository for this directory.");
  console.warn('   Register it with: orca repo add --path "<path>"');
  process.exit(0);
}

const adapter = new OrcaAdapter();
const base = await resolveBaseRef({ repoRoot: process.cwd() });

const result = await adapter.create({
  repoId,
  name: `${PHASE_2_IDENTITY.changeId}-${PHASE_2_IDENTITY.taskId}`,
  baseRef: base.ref,
  branch: PHASE_2_BRANCH,
});

console.warn("✅ Worktree created:");
console.warn("   path  :", result.worktreePath);
console.warn("   branch:", result.branch);
console.warn("   base  :", result.baseRef);

console.warn("\n✅ Note: Orca must honor the requested branch and base ref.");
console.warn("   Engine convention (lp/<project>/<change>/<task>) must be honored in Orca mode.");

await adapter.remove(result.worktreePath);

console.warn("✅ Worktree removed.");
import "dotenv/config";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { OrcaAdapter } from "../src/engine/adapters/orca-adapter";
import {
  PHASE_2_IDENTITY,
  PHASE_2_BRANCH,
  PHASE_2_BASE_REF,
} from "../tests/fixtures/phase-2/identity";

const execFileAsync = promisify(execFile);

try {
  await execFileAsync("orca", ["status", "--json"]);
} catch {
  console.warn("⏭  Orca not available — smoke test skipped (optional mode).");
  process.exit(0);
}

const adapter = new OrcaAdapter();
const result = await adapter.create({
  repoId: process.env.ORCA_REPO_ID!,
  name: `${PHASE_2_IDENTITY.changeId}-${PHASE_2_IDENTITY.taskId}`,
  baseRef: PHASE_2_BASE_REF,
  branch: PHASE_2_BRANCH,
});

console.warn(result);
await adapter.remove(result.worktreePath);
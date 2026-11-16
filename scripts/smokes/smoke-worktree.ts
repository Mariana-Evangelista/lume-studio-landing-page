import "dotenv/config";

process.env.USE_ORCA = "false";

import { createWorktreeAdapter } from "../../src/engine/adapters/worktree-factory";
import {
  PHASE_2_IDENTITY,
  PHASE_2_BRANCH,
  PHASE_2_BASE_REF,
} from "../../tests/engine/fixtures/phase-2/identity";

const { adapter, kind } = await createWorktreeAdapter();

if (kind !== "git") {
  throw new Error(`Expected "git" adapter, but "${kind}" was selected.`);
}

console.warn(`Selected adapter: ${kind}`);

const result = await adapter.create({
  repoId: "local",
  name: `${PHASE_2_IDENTITY.changeId}-${PHASE_2_IDENTITY.taskId}`,
  baseRef: PHASE_2_BASE_REF,
  branch: PHASE_2_BRANCH,
});

console.warn(result);

await adapter.remove(result.worktreePath);

console.warn("✅ Worktree removed.");
import "dotenv/config";
import { createWorktreeAdapter } from "../src/engine/adapters/worktree-factory";
import {
  PHASE_2_IDENTITY,
  PHASE_2_BRANCH,
  PHASE_2_BASE_REF,
} from "../tests/fixtures/phase-2/identity";

const { adapter, kind } = await createWorktreeAdapter();
console.warn(`Adapter selected: ${kind}`);

const result = await adapter.create({
  repoId: "local",
  name: `${PHASE_2_IDENTITY.changeId}-${PHASE_2_IDENTITY.taskId}`,
  baseRef: PHASE_2_BASE_REF,
  branch: PHASE_2_BRANCH,
});

console.warn(result);
await adapter.remove(result.worktreePath);
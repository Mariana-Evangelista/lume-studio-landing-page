import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const projectId = "acme-saas";
const changeId = `add-${projectId}-landing`;
const taskId = "task-1-1";
const branchName = `lp/${projectId}/${changeId}/${taskId}`;

console.warn("🧹Cleaning up residues from previous tests...");

try {
  execSync("git worktree prune", { stdio: "inherit" });
  try {
    execSync(`git worktree remove worktrees/${changeId}-${taskId} --force`, { stdio: "ignore" });
  } catch { void 0 }

  try {
    execSync(`git branch -D ${branchName}`, { stdio: "ignore" });
  } catch { void 0 }

  try {
    execSync(`orca worktree rm --worktree "name:${changeId}-${taskId}" --force --json`, { stdio: "ignore" });
  } catch { void 0 }

  rmSync("worktrees", { recursive: true, force: true });
  
  console.warn("✅ Cleanup complete. (The mastra.db database and the OpenSpec changes have been retained for analysis.)");
} catch (err) {
  console.error("Cleaning failure:", err);
}
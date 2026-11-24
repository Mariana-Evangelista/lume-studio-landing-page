import { cleanupWorkspace } from "../src/engine/lifecycles/cleanup-workspace";

async function main(): Promise<void> {
  const keepDatabase = process.argv.includes("--keep-db");

  console.warn("🧹 Cleaning up leftovers from previous runs...");
  if (keepDatabase) {
    console.warn("   Keeping data/mastra.db and data/task-runs.db (--keep-db).");
  }

  const summary = await cleanupWorkspace({ keepDatabase });

  console.warn("");
  console.warn(`Worktrees removed: ${summary.worktrees.length}`);
  console.warn(`Branches removed: ${summary.branches.length}`);
  console.warn(`Paths removed: ${summary.paths.length}`);

  if (summary.worktrees.length === 0 && summary.branches.length === 0 && summary.paths.length === 0) {
    console.warn("Nothing to clean. The workspace is already clean.");
  } else {
    console.warn("✅ Cleanup completed.");
  }
}

void main();

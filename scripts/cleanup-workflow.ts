import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

console.warn("🧹 Cleaning up leftovers from previous runs...");

try {
  execSync("git worktree prune", { stdio: "inherit" });

  const branchesOutput = execSync('git branch --list "lp/*" "Mariana-Evangelista/*"', { encoding: "utf-8" });
  const branches = branchesOutput
    .split("\n")
    .map(b => b.replace(/^[*+]\s+/, "").trim()) 
    .filter(Boolean);

  for (const branch of branches) {
    console.warn(`Deleting branch: ${branch}`);
    try {
        execSync(`git branch -D "${branch}"`, { stdio: "ignore" });
    } catch {
        console.warn(`⚠️ Could not delete branch ${branch} (it is probably in use by a worktree).`);
    }
  }

  rmSync("worktrees", { recursive: true, force: true });
  rmSync("data/mastra.db", { force: true });
  rmSync("data/mastra.db-shm", { force: true });
  rmSync("data/mastra.db-wal", { force: true });

  console.warn("✅ Cleanup completed.");
} catch (err) {
  console.error("Cleanup failed:", err);
}
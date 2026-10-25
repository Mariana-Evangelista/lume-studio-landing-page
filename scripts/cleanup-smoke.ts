import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

console.warn("🧹 Cleaning up leftovers from previous test runs...");

try {
  execSync("git worktree prune", { stdio: "inherit" });

  const branchesOutput = execSync('git branch --list "lp/acme-saas/*"', { encoding: "utf-8" });
  const branches = branchesOutput
    .split("\n")
    .map(b => b.trim())
    .filter(Boolean);

  for (const branch of branches) {
    const cleanBranch = branch.replace("* ", "");
    console.warn(`Deleting branch: ${cleanBranch}`);
    execSync(`git branch -D "${cleanBranch}"`, { stdio: "ignore" });
  }

  try {
    execSync(
      `orca worktree rm --worktree "name:add-acme-saas-landing-theme-foundation" --force --json`,
      { stdio: "ignore" }
    );
  } catch {
    void 0;
  }

  rmSync("worktrees", { recursive: true, force: true });

  console.warn("✅ Cleanup completed.");
} catch (err) {
  console.error("Cleanup failed:", err);
}
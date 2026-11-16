import "dotenv/config";
import { execFile, execSync } from "node:child_process";
import { promisify } from "node:util";
import readline from "node:readline/promises";
import { stdin as input, stdout as output, exit } from "node:process";
import Database from "better-sqlite3";
import { mastra } from "../src/mastra";
import { join } from "node:path";
import { readdir, readFile } from "node:fs/promises";

const execFileAsync = promisify(execFile);

interface AwaitingReviewPR {
  number: number;
  url: string;
}

async function hasPendingTasks(): Promise<boolean> {
  const changesDir = join(process.cwd(), "openspec", "changes");
  try {
    const changes = await readdir(changesDir);
    for (const change of changes) {
      if (change === "archive") continue;
      const tasksPath = join(changesDir, change, "tasks.md");
      try {
        const content = await readFile(tasksPath, "utf-8");
        if (/^[-*]\s+\[\s*\]/m.test(content)) {
          return true;
        }
      } catch {
        void 0
      }
    }
  } catch {
    return false;
  }
  return false;
}

async function getAwaitingReviewPR(
  domainRunId?: string
): Promise<AwaitingReviewPR | null> {
  const db = new Database("data/task-runs.db");
  try {
    const select = `SELECT pr_number AS number, pr_url AS url FROM task_runs`;

    if (domainRunId) {
      const scoped = db
        .prepare(
          `${select}
           WHERE run_id = ? AND pr_number IS NOT NULL
             AND status IN ('awaiting-review', 'approved')`
        )
        .get(domainRunId) as AwaitingReviewPR | undefined;
      if (scoped) return scoped;
    }

    const row = db
      .prepare(
        `${select}
         WHERE status = 'awaiting-review' AND pr_number IS NOT NULL
         ORDER BY updated_at DESC
         LIMIT 1`
      )
      .get() as AwaitingReviewPR | undefined;
    return row ?? null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function getPRState(
  prNumber: number,
  cwd: string
): Promise<"OPEN" | "MERGED" | "CLOSED"> {
  const { stdout } = await execFileAsync(
    "gh",
    ["pr", "view", String(prNumber), "--json", "state"],
    { cwd, shell: true }
  );
  const parsed = JSON.parse(stdout) as { state: "OPEN" | "MERGED" | "CLOSED" };
  return parsed.state;
}

async function mergePR(prNumber: number, cwd: string): Promise<void> {
  await execFileAsync(
    "gh",
    ["pr", "merge", String(prNumber), "--squash"],
    { cwd, shell: true }
  );
}

async function main() {
  const runId = process.argv[2];

  if (!runId) {
    console.error("❌ Usage: npx tsx scripts/resume-workflow.ts <runId>");
    console.error("Example: npx tsx scripts/resume-workflow.ts 3faf85b6-0074-4af3-bca3-a08f27a22285");
    exit(1);
  }

  const workflow = mastra.getWorkflow("websites-workflow");
  const state = await workflow.getWorkflowRunById(runId);

  if (!state) {
    console.error(`❌ Run not found: ${runId}`);
    exit(1);
  }

  if (state.status !== "suspended") {
    console.error(`❌ Run ${runId} cannot be resumed (status: ${state.status}).`);
    if (state.status === "failed" || state.status === "bailed") {
      console.error(`   Reason: ${state.error?.message ?? "unknown error"}`);
      console.error("   This run is terminal. A failed run keeps the workspace booked in");
      console.error("   task_runs, so fix the cause, close the bookkeeping (tasks.md +");
      console.error("   data/task-runs.db), and start a new run with `npm run engine:run`.");
    } else if (state.status === "success") {
      console.error("   The run already finished. Start the next task with `npm run engine:run`.");
    }
    exit(1);
  }

  const projectRoot = process.cwd();

  const domainRunId = (state.payload as { runId?: string } | undefined)?.runId;
  const pr = await getAwaitingReviewPR(domainRunId);

  if (!pr) {
    console.error("❌ No PR found in task_runs with status 'awaiting-review'.");
    if (domainRunId) {
      console.error(`   Looked for run_id '${domainRunId}' and any awaiting-review task.`);
    }
    console.error("   This is unexpected - every task should open a PR before suspending.");
    console.error("   Please check the database manually: data/task-runs.db");
    exit(1);
  }

  console.warn(`📦 Found PR #${pr.number}: ${pr.url}`);

  const prState = await getPRState(pr.number, projectRoot);
  console.warn(`📊 Current PR state: ${prState}`);

  if (prState === "MERGED") {
    console.warn("✅ PR already merged. Proceeding to resume...");
  } else if (prState === "OPEN") {
    if (!input.isTTY) {
      console.error("❌ PR is still open, but we are in a non-interactive environment.");
      console.error("   Please merge the PR manually on GitHub and run this script again.");
      exit(1);
    }

    const rl = readline.createInterface({ input, output });
    const answer = await rl.question(
      `\n🤔 PR #${pr.number} is still OPEN. Do you want to merge it now? (y/N) `
    );
    rl.close();

    if (answer.trim().toLowerCase() === "y") {
      console.warn(`🔀 Merging PR #${pr.number} (squash)...`);
      try {
        await mergePR(pr.number, projectRoot);
        console.warn(`✅ PR #${pr.number} merged.`);
        console.warn("   Waiting 2s for GitHub to update the PR state...");
        await new Promise((r) => setTimeout(r, 2000));
      } catch (err) {
        console.error(`❌ Failed to merge PR: ${(err as Error).message}`);
        console.error("   Please merge manually on GitHub and run this script again.");
        exit(1);
      }
    } else {
      console.warn("\n⏭️ Skipping merge.");
      console.warn("   Please merge the PR manually on GitHub and run this script again.");
      console.warn("   Or close the PR without merging to reject it.");
      exit(0);
    }
  } else if (prState === "CLOSED") {
    console.error(`❌ PR #${pr.number} was closed without merging.`);
    console.error("   The task cannot be completed. Options:");
    console.error("   - Reopen the PR on GitHub and merge it, then run this script again.");
    console.error("   - Or open a new PR from the same branch.");
    exit(1);
  }

  console.warn(`\n🔄 Syncing local repository with origin/master...`);

  try {
    await execFileAsync("git", ["checkout", "master"], { cwd: projectRoot, shell: true });

    await execFileAsync("git", ["pull", "origin", "master"], { cwd: projectRoot, shell: true });

    console.warn("✅ Local repository is up to date with origin/master.");
  } catch (err) {
    console.error(`❌ Failed to sync local repository: ${(err as Error).message}`);
    console.error("   Please resolve any local conflicts manually and try again.");
    exit(1);
  }

  console.warn(`\n🔄 Resuming workflow ${runId}...`);
  const run = await workflow.createRun({ runId });

  try {
    const result = await run.resume({
      step: "open-pr",
      resumeData: { decision: "approve", comment: "LGTM! Merged." },
    });

    console.warn("\n✅ Workflow resumed!");
    console.warn("Final status:", result.status);

    if (result.status === "suspended") {
      console.warn("\n🛑 Workflow suspended again, waiting for the next task.");
      console.warn("💡 To resume again, run:");
      console.warn(`   npx tsx scripts/resume-workflow.ts ${runId}`);
    } else if (result.status === "success") {
      console.warn("🎉 All tasks completed successfully!");

       const pending = await hasPendingTasks();

       if (pending) {
        console.warn("\n🚀 Starting the next task automatically...");
        try {
          execSync("npm run engine:run", { stdio: "inherit" });
        } catch (e) {
          console.error("❌ Failed to auto-run engine:run:", (e as Error).message);
        }
      } else {
        console.warn("\n🏁 No pending tasks left. The project is complete!");
      }
    }
  } catch (err) {
    console.error("\n❌ Failed to resume workflow:", (err as Error).message);
  }
}

void main();
import "dotenv/config";
import { execFile, execSync } from "node:child_process";
import { promisify } from "node:util";
import readline from "node:readline/promises";
import { stdin as input, stdout as output, exit } from "node:process";
import Database from "better-sqlite3";
import { mastra } from "../src/mastra";
import { join } from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { normalizeBranchName, resolveBaseRef } from "../src/engine/git/base-ref";
import { retryPendingModuleCleanup } from "../src/engine/lifecycles/cleanup-worktree";
import { cleanupFailedRun } from "./cleanup-failed-run";

const execFileAsync = promisify(execFile);

interface AwaitingReviewPR {
  number: number;
  url: string;
}

type PrState = "OPEN" | "MERGED" | "CLOSED";

interface SuspendedState {
  payload?: { runId?: string };
  suspendedPaths?: Record<string, number[]>;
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
        void 0;
      }
    }
  } catch {
    return false;
  }
  return false;
}

async function getAwaitingReviewPR(domainRunId?: string): Promise<AwaitingReviewPR | null> {
  const db = new Database("data/task-runs.db");
  try {
    const select = `SELECT pr_number AS number, pr_url AS url FROM task_runs`;

    if (domainRunId) {
      const scoped = db
        .prepare(
          `${select}
           WHERE run_id = ? AND pr_number IS NOT NULL
             AND status IN ('awaiting-review', 'approved', 'merged')`,
        )
        .get(domainRunId) as AwaitingReviewPR | undefined;
      if (scoped) return scoped;
    }

    const row = db
      .prepare(
        `${select}
         WHERE status = 'awaiting-review' AND pr_number IS NOT NULL
         ORDER BY updated_at DESC
         LIMIT 1`,
      )
      .get() as AwaitingReviewPR | undefined;
    return row ?? null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function getPRState(prNumber: number, cwd: string): Promise<PrState> {
  const { stdout } = await execFileAsync(
    "gh",
    ["pr", "view", String(prNumber), "--json", "state"],
    { cwd },
  );
  const parsed = JSON.parse(stdout) as { state: PrState };
  return parsed.state;
}

async function mergePR(prNumber: number, cwd: string): Promise<void> {
  await execFileAsync("gh", ["pr", "merge", String(prNumber), "--squash"], {
    cwd,
  });
}

/**
 * Finds the step that actually suspended the run. Older runs only know
 * `open-pr`; newer runs suspend again at `verify-merge` while the PR is open.
 */
function resolveSuspendedStep(state: SuspendedState): string | null {
  const paths = state.suspendedPaths ?? {};
  const steps = Object.entries(paths)
    .filter(([, indexes]) => Array.isArray(indexes) && indexes.length > 0)
    .map(([step]) => step);

  const isStep = (step: string, id: string): boolean =>
    step === id || step.endsWith(`.${id}`) || step.includes(id);

  return (
    steps.find((step) => isStep(step, "verify-merge")) ??
    steps.find((step) => isStep(step, "open-pr")) ??
    steps[0] ??
    null
  );
}

async function syncBaseBranch(): Promise<void> {
  const projectRoot = process.cwd();

  let base: Awaited<ReturnType<typeof resolveBaseRef>>;
  try {
    base = await resolveBaseRef({ repoRoot: projectRoot });
  } catch (error) {
    console.warn(`⚠️ Could not resolve the base ref: ${(error as Error).message}`);
    return;
  }

  const branch = normalizeBranchName(base.branch);
  console.warn(`🔄 Syncing local repository with ${base.ref} (${branch})...`);

  try {
    await execFileAsync("git", ["checkout", branch], { cwd: projectRoot });
  } catch (error) {
    console.warn(`⚠️ Could not checkout ${branch}: ${(error as Error).message}`);
    console.warn("   Continuing; worktrees are created from the fetched base ref.");
    return;
  }

  try {
    await execFileAsync("git", ["fetch", "origin", branch], { cwd: projectRoot });
  } catch (error) {
    throw new Error(`Could not fetch origin/${branch}: ${(error as Error).message}`, {
      cause: error,
    });
  }

  const { stdout } = await execFileAsync(
    "git",
    ["rev-list", "--left-right", "--count", `HEAD...origin/${branch}`],
    { cwd: projectRoot },
  );
  const [ahead = 0, behind = 0] = stdout
    .trim()
    .split(/\s+/)
    .map((value) => Number(value));

  if (behind === 0) {
    if (ahead > 0) {
      console.warn(`ℹ️ Local branch is ${ahead} commit(s) ahead of origin/${branch}.`);
    }
    return;
  }

  try {
    if (ahead === 0) {
      await execFileAsync("git", ["merge", "--ff-only", `origin/${branch}`], {
        cwd: projectRoot,
      });
      console.warn(`✅ Fast-forwarded ${branch} to origin/${branch}.`);
      return;
    }

    await execFileAsync("git", ["merge", "--no-edit", `origin/${branch}`], {
      cwd: projectRoot,
    });
    console.warn(`✅ Merged origin/${branch} into ${branch}.`);
  } catch (error) {
    throw new Error(
      `Could not synchronize ${branch} with origin/${branch}: ${(error as Error).message}`,
      { cause: error },
    );
  }
}

async function main() {
  const runId = process.argv[2];

  if (!runId) {
    console.error("❌ Usage: npx tsx scripts/resume-workflow.ts <runId>");
    console.error(
      "Example: npx tsx scripts/resume-workflow.ts 3faf85b6-0074-4af3-bca3-a08f27a22285",
    );
    exit(1);
  }

  try {
    await retryPendingModuleCleanup();
  } catch (error: unknown) {
    console.warn(`⚠️ Could not retry quarantined node_modules cleanup: ${(error as Error).message}`);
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
    const cleanup = await cleanupFailedRun({
      domainRunId: state.payload?.runId,
      mastraRunId: runId,
      source: "workflow",
    });
    if (cleanup.cleaned) {
      console.warn("🧹 Engine/workflow failure artifacts were cleaned automatically.");
    }
    for (const error of cleanup.errors) {
      console.warn(`⚠️ Cleanup: ${error}`);
    }
    exit(1);
  }

  const projectRoot = process.cwd();
  const domainRunId = state.payload?.runId;
  const suspendedStep = resolveSuspendedStep(state);

  if (!suspendedStep) {
    console.error("❌ Could not determine which step suspended this run.");
    console.error("   Inspect the run with `npm run engine:list-runs`.");
    exit(1);
  }

  console.warn(`🛑 Suspended at step: ${suspendedStep}`);

  const pr = await getAwaitingReviewPR(domainRunId);

  if (!pr) {
    console.error("❌ No PR found in task_runs for this run.");
    if (domainRunId) {
      console.error(`   Looked for run_id '${domainRunId}'.`);
    }
    console.error("   Every task should open a PR before suspending. Check data/task-runs.db.");
    exit(1);
  }

  console.warn(`📦 Found PR #${pr.number}: ${pr.url}`);

  const prState = await getPRState(pr.number, projectRoot);
  console.warn(`📊 Current PR state: ${prState}`);

  let merged = prState === "MERGED";

  if (prState === "CLOSED") {
    console.error(`❌ PR #${pr.number} was closed without merging.`);
    console.error("   The task cannot be completed. Options:");
    console.error("   - Reopen the PR on GitHub and merge it, then run this script again.");
    console.error("   - Or open a new PR from the same branch.");
    exit(1);
  }

  if (prState === "OPEN") {
    if (input.isTTY) {
      const rl = readline.createInterface({ input, output });
      const answer = await rl.question(
        `\n🤔 PR #${pr.number} is still OPEN. Do you want to merge it now? (y/N) `,
      );
      rl.close();

      if (answer.trim().toLowerCase() === "y") {
        console.warn(`🔀 Merging PR #${pr.number} (squash)...`);
        try {
          await mergePR(pr.number, projectRoot);
          merged = true;
          console.warn(`✅ PR #${pr.number} merged.`);
          console.warn("   Waiting 2s for GitHub to update the PR state...");
          await new Promise((resolve) => setTimeout(resolve, 2000));
        } catch (error) {
          console.error(`❌ Failed to merge PR: ${(error as Error).message}`);
          console.error("   Merge manually on GitHub and run this script again.");
          exit(1);
        }
      }
    }

    if (!merged && suspendedStep === "open-pr") {
      console.warn("\n⏭️ Skipping merge.");
      console.warn("   Merge the PR on GitHub and run this script again.");
      console.warn("   Or close the PR without merging to reject it.");
      exit(0);
    }

    if (!merged) {
      console.warn("\n⏸️ PR is still open. verify-merge will recheck and suspend again.");
    }
  }

  if (merged) {
    await syncBaseBranch();
  }

  console.warn(`\n🔄 Resuming workflow ${runId} at ${suspendedStep}...`);
  const run = await workflow.createRun({ runId });

  try {
    const result =
      suspendedStep === "open-pr"
        ? await run.resume({
            step: suspendedStep,
            resumeData: { decision: "approve", comment: "LGTM! Merged." },
          })
        : await run.resume({ step: suspendedStep });

    console.warn("\n✅ Workflow resumed!");
    console.warn("Final status:", result.status);

    if (result.status === "suspended") {
      console.warn("\n🛑 Workflow suspended again.");
      console.warn("   Merge the PR, then recheck:");
      console.warn(`   npm run engine:resume ${runId}`);
    } else if (result.status === "success") {
      console.warn("🎉 All tasks completed successfully!");

      const pending = await hasPendingTasks();

      if (pending) {
        console.warn("\n🚀 Starting the next task automatically...");
        try {
          execSync("npm run engine:run", { stdio: "inherit" });
        } catch (error) {
          console.error("❌ Failed to auto-run engine:run:", (error as Error).message);
        }
      } else {
        console.warn("\n🏁 No pending tasks left. The project is complete!");
      }
    } else if (result.status === "failed") {
      process.exitCode = 1;
      const cleanup = await cleanupFailedRun({
        domainRunId,
        mastraRunId: runId,
        source: "workflow",
      });

      if (cleanup.cleaned) {
        console.warn("\n🧹 Engine/workflow failure artifacts were cleaned automatically.");
      }

      for (const cleanupError of cleanup.errors) {
        console.warn(`⚠️ Cleanup: ${cleanupError}`);
      }
    }
  } catch (error) {
    console.error("\n❌ Failed to resume workflow:", (error as Error).message);
    process.exitCode = 1;

    const cleanup = await cleanupFailedRun({
      domainRunId,
      mastraRunId: runId,
      source: "workflow",
    });
    if (cleanup.cleaned) {
      console.warn("🧹 Engine/workflow failure artifacts were cleaned automatically.");
    }
    for (const cleanupError of cleanup.errors) {
      console.warn(`⚠️ Cleanup: ${cleanupError}`);
    }
  }
}

void main().catch((error) => {
  console.error("\n❌ Failed to resume workflow:", (error as Error).message);
  process.exitCode = 1;
});

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { EngineFailureError } from "../src/engine/failures/failure";
import { runEnginePreflight } from "../src/engine/preflight/run-preflight";
import { syncRepositoryDependencies } from "../src/engine/worktree/dependency-sync";
import { cleanupFailedRun } from "./cleanup-failed-run";

async function main() {
  console.warn("🚀 Starting the Website Engine...\n");

  const preflight = await runEnginePreflight();
  if (!preflight.success) {
    console.error("❌ Preflight failed:");
    for (const error of preflight.errors) {
      console.error(`- ${error.message}`);
      if (error.detail) {
        for (const line of error.detail.split(/\r?\n/)) {
          console.error(`  ${line}`);
        }
      }
    }
    process.exitCode = 1;
    return;
  }

  for (const warning of preflight.warnings) {
    console.warn(`⚠️ ${warning.message}`);
  }

  const pageSpec = preflight.pageSpec;
  console.warn(`Base ref: ${preflight.baseRef.ref} (${preflight.baseRef.source})\n`);

  try {
    await syncRepositoryDependencies({ repoRoot: process.cwd() });
  } catch (error: unknown) {
    console.error(`❌ Could not prepare the repository dependencies: ${(error as Error).message}`);
    process.exitCode = 1;
    return;
  }

  const { mastra } = await import("../src/mastra");
  const workflow = mastra.getWorkflow("websites-workflow");
  const run = await workflow.createRun();

  const mastraRunId = run.runId;
  const domainRunId = randomUUID();

  console.warn(`Project: ${pageSpec.project.name}`);
  console.warn(`Mastra Run ID (use this to resume): ${mastraRunId}`);
  console.warn(`Domain Run ID (TaskRun): ${domainRunId}\n`);

  try {
    const result = await run.start({
      inputData: {
        runId: domainRunId,
        pageSpec,
      },
    });

    if (result.status === "suspended") {
      console.warn("\n🛑 Workflow SUSPENDED, waiting for PR review");
      console.warn("\n💡 To resume after the merge, run:");
      console.warn(`npx tsx scripts/resume-workflow.ts ${mastraRunId}`);
    } else {
      console.warn("\n✅ Workflow finished with status:", result.status);

      if (result.status === "failed") {
        process.exitCode = 1;
        const cleanup = await cleanupFailedRun({
          domainRunId,
          mastraRunId,
          source: "workflow",
        });

        if (cleanup.cleaned) {
          console.warn("\n🧹 Engine/workflow failure artifacts were cleaned automatically.");
        }

        for (const error of cleanup.errors) {
          console.warn(`⚠️ Cleanup: ${error}`);
        }
      }
    }
  } catch (err) {
    console.error("\n❌ Workflow failed:");
    console.error((err as Error).message);
    process.exitCode = 1;

    const cleanup = await cleanupFailedRun({
      domainRunId,
      mastraRunId,
      source: err instanceof EngineFailureError ? "engine" : "workflow",
    });
    if (cleanup.cleaned) {
      console.warn("\n🧹 Engine/workflow failure artifacts were cleaned automatically.");
    }
    for (const error of cleanup.errors) {
      console.warn(`⚠️ Cleanup: ${error}`);
    }
  }
}

void main().catch((error) => {
  console.error("\n❌ Workflow failed before start:");
  console.error((error as Error).message);
  process.exitCode = 1;
});

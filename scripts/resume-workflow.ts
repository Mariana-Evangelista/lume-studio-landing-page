import "dotenv/config";
import { mastra } from "../src/mastra";

async function main() {
  const runId = process.argv[2];
  const taskIndexStr = process.argv[3];
  const taskIndex =
    taskIndexStr !== undefined ? parseInt(taskIndexStr, 10) : undefined;

  if (!runId || taskIndex === undefined) {
    console.error(
      "❌ Usage: npx tsx scripts/resume-workflow.ts <runId> <taskIndex>"
    );
    console.error(
      "Example: npx tsx scripts/resume-workflow.ts 3faf85b6-0074-4af3-bca3-a08f27a22285 0"
    );
    process.exit(1);
  }

  console.warn(
    `🔄 Resuming workflow ${runId} with 'approve' for Task ${taskIndex}...`
  );

  const workflow = mastra.getWorkflow("landing-page-workflow");
  const state = await workflow.getWorkflowRunById(runId);

  if (!state || state.status !== "suspended") {
    console.error(
      `❌ Run not found or is not suspended (status: ${state?.status}).`
    );
    process.exit(1);
  }

  const run = await workflow.createRun({ runId });

  try {
    const result = await run.resume({
      step: "open-pr",
      forEachIndex: taskIndex,
      resumeData: {
        decision: "approve",
        comment: "LGTM! Code validated.",
      },
    });

    console.warn("\n✅ Workflow resumed!");
    console.warn("Final status:", result.status);

    if (result.status === "suspended") {
      console.warn(
        `\n🛑 The workflow has progressed and is now suspended, waiting for Task ${
          taskIndex + 1
        }.`
      );
      console.warn("💡 To resume, run:");
      console.warn(
        `npx tsx scripts/resume-workflow.ts ${runId} ${taskIndex + 1}`
      );
    } else if (result.status === "success") {
      console.warn("🎉 All tasks have been completed successfully!");
    }
  } catch (err) {
    console.error(
      "\n❌ Failed to resume workflow:",
      (err as Error).message
    );
  }
}

main();
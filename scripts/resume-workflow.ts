import "dotenv/config";
import { mastra } from "../src/mastra";

async function main() {
  const runId = process.argv[2];

  if (!runId) {
    console.error(
      "❌ Usage: npx tsx scripts/resume-workflow.ts <runId>"
    );
    console.error(
      "Example: npx tsx scripts/resume-workflow.ts 3faf85b6-0074-4af3-bca3-a08f27a22285"
    );
    process.exit(1);
  }

  console.warn(
    `🔄 Resuming workflow ${runId} with 'approve'`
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
      step: "task-workflow", 
      resumeData: {
        decision: "approve",
        comment: "LGTM! Merged.",
      },
    });

    console.warn("\n✅ Workflow resumed!");
    console.warn("Final status:", result.status);

    if (result.status === "suspended") {
      console.warn(
        `\n🛑 The workflow has progressed and is now suspended.`
      );
      console.warn("💡 To resume, run:");
      console.warn(
        `npx tsx scripts/resume-workflow.ts ${runId}`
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
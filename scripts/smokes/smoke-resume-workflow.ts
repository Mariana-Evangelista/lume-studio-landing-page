import "dotenv/config";
import { mastra } from "../../src/mastra";

async function main() {
  const runId = process.argv[2];
  const taskIndex = process.argv[3] ? parseInt(process.argv[3], 10) : undefined;

  if (!runId) {
    console.error("❌ Usage: npx tsx scripts/smokes/smoke-resume-workflow.ts <runId>");
    console.error(
      "Example: npx tsx scripts/smokes/smoke-resume-workflow.ts 3faf85b6-0074-4af3-bca3-a08f27a22285"
    );
    process.exit(1);
  }

  console.warn(`🔄 Resuming workflow ${runId} with the 'approve' decision...`);

  const workflow = mastra.getWorkflow("landing-page-workflow");

  const state = await workflow.getWorkflowRunById(runId);

  if (!state) {
    console.error(`❌ Run not found in storage: ${runId}`);
    process.exit(1);
  }

  console.warn(`📊 Current status of the run: ${state.status}`);

  const run = await workflow.createRun({ runId })

  if (!run) {
    console.error(`❌ Run not found: ${runId}`);
    process.exit(1);
  }

  try {
    const result = await run.resume({
      step: "open-pr",
      forEachIndex: taskIndex,
      resumeData: {
        decision: "approve",
        comment: "LGTM! The generated code looks correct."
      },
    });

    console.warn("\n✅ Workflow resumed and completed!");
    console.warn("Final status:", result.status);

    if (result.status === "success") {
      console.warn("Result:", JSON.stringify(result.result, null, 2));
    }
  } catch (err) {
    console.error("\n❌ Error while resuming the workflow:", (err as Error).message);
  }
}

main();
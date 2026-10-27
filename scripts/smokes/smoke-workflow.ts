import "dotenv/config";
import { mastra } from "../../src/mastra";
import validFixture from "../../tests/engine/fixtures/valid/landing-page-example.json" with { type: "json" };

async function main() {
  console.warn("🚀 Starting the landing page workflow...\n");

  const workflow = mastra.getWorkflow("landing-page-workflow");
  const run = await workflow.createRun();

  const mastraRunId = run.runId;

  const domainRunId = crypto.randomUUID();

  console.warn(`Mastra Run ID (for resume): ${mastraRunId}`);
  console.warn(`Domain Run ID (TaskRun): ${domainRunId}`);
  console.warn(`Project: ${validFixture.project.id}\n`);

  try {
    const result = await run.start({
      inputData: {
        runId: domainRunId,
        pageSpec: validFixture,
        changeId: `add-${validFixture.project.id}-landing`,
        taskId: `landing-page-${validFixture.project.id}`,
      },
    });

    if (result.status === "suspended") {
      console.warn("\n🛑 Workflow SUSPENDED, awaiting human review.");
      console.warn("Suspension payload:", JSON.stringify(result.suspended, null, 2));
      
    } else {
      console.warn("\n✅ Workflow completed with status:", result.status);
    }
  } catch (err) {
    console.error("\n❌ Workflow failed:");
    console.error((err as Error).message);
    process.exit(1);
  }
}

main();
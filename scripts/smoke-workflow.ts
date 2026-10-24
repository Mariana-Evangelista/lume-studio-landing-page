import "dotenv/config";
import { mastra } from "../src/mastra";
import validFixture from "../tests/fixtures/valid/landing-page-example.json" with { type: "json" };

async function main() {
  console.warn("🚀 Starting the landing page workflow...\n");

  const workflow = mastra.getWorkflow("landing-page-workflow");
  const run = await workflow.createRun();

  const runId = crypto.randomUUID();

  console.warn(`Run ID: ${runId}`);
  console.warn(`Projeto: ${validFixture.project.id}`);
  console.warn(`Change: add-${validFixture.project.id}-landing\n`);

  try {
    const result = await run.start({
      inputData: {
        runId,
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
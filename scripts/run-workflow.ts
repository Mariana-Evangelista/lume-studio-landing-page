import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { mastra } from "../src/mastra";
import { PageSpecSchema } from "../src/engine/schemas";

async function main() {
  console.warn("🚀 Starting the Landing Page Engine...\n");

  const specPath = resolve(process.cwd(), "page-spec.json");
  const rawSpec = await readFile(specPath, "utf-8");
  const pageSpec = PageSpecSchema.parse(JSON.parse(rawSpec));

  const workflow = mastra.getWorkflow("landing-page-workflow");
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
        changeId: `add-${pageSpec.project.id}-landing`,
        taskId: "init",
      },
    });

    if (result.status === "suspended") {
      console.warn("\n🛑 Workflow SUSPENDED, waiting for PR review (Task 0).");
      console.warn("\n💡 To resume after the merge, run:");
      console.warn(`npx tsx scripts/resume-workflow.ts ${mastraRunId} 0\n`);
    } else {
      console.warn("\n✅ Workflow finished with status:", result.status);
    }
  } catch (err) {
    console.error("\n❌ Workflow failed:");
    console.error((err as Error).message);
  }
}

main();
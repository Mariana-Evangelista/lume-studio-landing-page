import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { mastra } from "../src/mastra";
import { normalizePageSpec } from "../src/engine/normalizers/page-spec-v2";

async function main() {
  console.warn("🚀 Starting the Website Engine...\n");

  const specPath = resolve(process.cwd(), "page-spec.json");
  const rawSpec = await readFile(specPath, "utf-8");
  const normalized = normalizePageSpec(JSON.parse(rawSpec));
  if (!normalized.success) {
    console.error("PageSpec invalido:");
    for (const error of normalized.errors) {
      console.error(`- [${error.path}] ${error.message}`);
    }
    process.exit(1);
  }
  const pageSpec = normalized.data;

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
    }
  } catch (err) {
    console.error("\n❌ Workflow failed:");
    console.error((err as Error).message);
  }
}

main();

import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { createPageSpecGeneratorAgent, type PageSpecGeneratorAgent } from "./agent";
import { PageSpecGeneratorError } from "./errors";
import { isHelpRequest, pageSpecGeneratorUsage, parsePageSpecArgs } from "./options";
import { runPageSpecGeneration } from "./run";

async function confirmOverwrite(outputLabel: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;

  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await readline.question(`${outputLabel} already exists. Overwrite? (y/N) `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    readline.close();
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (isHelpRequest(argv)) {
    console.warn(pageSpecGeneratorUsage());
    return;
  }

  const options = parsePageSpecArgs(argv);
  let agent: PageSpecGeneratorAgent | undefined;

  const requestSpec = async (prompt: string): Promise<string> => {
    agent ??= await createPageSpecGeneratorAgent();
    return agent.request(prompt);
  };

  try {
    const result = await runPageSpecGeneration({
      ...options,
      requestSpec,
      confirmOverwrite,
    });

    for (const warning of result.warnings) {
      console.warn(`warning: ${warning}`);
    }

    if (result.written) {
      console.warn(`PageSpec written to ${result.outputPath}`);
      return;
    }

    console.warn(result.json.trimEnd());
  } finally {
    agent?.close();
  }
}

main().catch((error: unknown) => {
  if (error instanceof PageSpecGeneratorError) {
    console.error(`error: ${error.message}`);
    for (const detail of error.details) {
      console.error(`  - ${detail}`);
    }
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }

  process.exitCode = 1;
});

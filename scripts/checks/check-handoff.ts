import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { HandoffSchema } from "../../src/engine/schemas/handoff";

function parseRoot(args: string[]): string {
  const index = args.indexOf("--root");
  return resolve(index >= 0 ? args[index + 1]! : process.cwd());
}

async function main(): Promise<void> {
  const root = parseRoot(process.argv.slice(2));
  const handoffPath = join(root, ".workflow", "handoff.json");

  let content: string;
  try {
    content = await readFile(handoffPath, "utf8");
  } catch {
    console.error(`❌ Handoff not found: ${handoffPath}`);
    process.exitCode = 1;
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error: unknown) {
    console.error(`❌ Handoff is not valid JSON: ${(error as Error).message}`);
    process.exitCode = 1;
    return;
  }

  const result = HandoffSchema.safeParse(parsed);
  if (!result.success) {
    console.error("❌ Handoff does not match the workflow contract:");
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join(".") : "handoff";
      console.error(`  - ${path}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  console.warn(`Handoff valid: ${handoffPath}`);
}

void main();

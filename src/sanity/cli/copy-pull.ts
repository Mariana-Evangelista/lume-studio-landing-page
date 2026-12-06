import { readClient } from "./client";
import { promoteCopy } from "./copy";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await promoteCopy({
    root: process.cwd(),
    client: readClient(),
    drafts: args.includes("--drafts"),
    dryRun: args.includes("--dry-run"),
    force: args.includes("--force"),
    strict: args.includes("--strict"),
  });
  if (args.includes("--strict") && !result.changed) {
    console.warn("Copy is already in sync; strict mode found no fallback fields to report.");
  }
  console.warn(result.changed ? "Copy promoted into src/static-data." : "Copy is up to date.");
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

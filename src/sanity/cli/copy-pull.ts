import { readClient } from "./client";
import { promoteCopy } from "./copy";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const result = await promoteCopy({
    root: process.cwd(),
    client: readClient(),
    drafts: args.includes("--drafts"),
    dryRun: check || args.includes("--dry-run"),
    force: args.includes("--force"),
    strict: args.includes("--strict"),
  });

  for (const fallback of result.fallbacks) {
    console.warn(`Copy field fell back to the code baseline: ${fallback}`);
  }

  if (check) {
    console.warn(result.changed ? "Copy drift detected." : "Copy is in sync.");
    if (result.changed) process.exitCode = 1;
    return;
  }

  console.warn(result.changed ? "Copy promoted into src/static-data." : "Copy is up to date.");
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

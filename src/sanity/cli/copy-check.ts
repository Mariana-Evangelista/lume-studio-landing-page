import { readClient } from "./client";
import { checkCopy } from "./copy";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await checkCopy({
    root: process.cwd(),
    client: readClient(),
    drafts: args.includes("--drafts"),
    force: args.includes("--force"),
  });

  for (const fallback of result.fallbacks) {
    console.warn(`Copy field fell back to the code baseline: ${fallback}`);
  }

  console.warn(result.changed ? "Copy drift detected." : "Copy is in sync.");
  if (result.changed) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

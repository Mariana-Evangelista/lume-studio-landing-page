import { readClient } from "./client";
import { checkContent } from "./content";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await checkContent({
    root: process.cwd(),
    client: readClient(),
    projectId: "",
    dataset: "",
    drafts: args.includes("--drafts"),
  });
  if (!result.media.success) {
    for (const error of result.media.errors) console.error(`  - ${error}`);
  }
  console.warn(result.copy.changed ? "Copy drift detected." : "Copy is in sync.");
  if (!result.media.success || result.copy.changed) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

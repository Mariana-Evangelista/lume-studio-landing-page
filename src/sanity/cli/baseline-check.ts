import { readClient } from "./client";
import { checkCopy } from "./copy";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await checkCopy({
    root: process.cwd(),
    client: readClient(),
    drafts: args.includes("--drafts"),
    force: true,
  });

  if (result.changed) {
    console.warn(
      "Baseline drift detected: the published section documents differ from src/static-data.",
    );
    console.warn("Review the Studio document or run npm run sanity:content:pull.");
    return;
  }

  console.warn("Baseline matches src/static-data.");
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

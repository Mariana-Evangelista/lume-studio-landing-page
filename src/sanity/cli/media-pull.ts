import { sanityDataset, sanityProjectId, readClient } from "./client";
import { promoteMedia } from "./media";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await promoteMedia({
    root: process.cwd(),
    client: readClient(),
    projectId: sanityProjectId(),
    dataset: sanityDataset(),
    dryRun: args.includes("--dry-run"),
    allowSameAlt: args.includes("--allow-same-alt"),
  });

  for (const line of result.summary) console.warn(line);
  console.warn(
    result.changed
      ? `Media promoted: ${Object.keys(result.manifest.slots).length} slot(s).`
      : "Media is up to date.",
  );
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

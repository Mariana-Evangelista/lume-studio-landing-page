import { readClient, sanityDataset, sanityProjectId } from "./client";
import { promoteContent } from "./content";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await promoteContent({
    root: process.cwd(),
    client: readClient(),
    projectId: sanityProjectId(),
    dataset: sanityDataset(),
    drafts: args.includes("--drafts"),
    dryRun: args.includes("--dry-run"),
    force: args.includes("--force"),
    strict: args.includes("--strict"),
    allowSameAlt: args.includes("--allow-same-alt"),
  });

  for (const fallback of result.copy.fallbacks) {
    console.warn(`Copy field fell back to the code baseline: ${fallback}`);
  }

  console.warn(
    result.copy.changed || result.media.changed
      ? "Copy and media promoted."
      : "Content is up to date.",
  );
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

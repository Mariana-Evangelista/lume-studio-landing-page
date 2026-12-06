import { writeClient } from "./client";
import { listOrphanAssets } from "./assets";

async function main(): Promise<void> {
  const assets = await listOrphanAssets(writeClient());
  if (assets.length === 0) {
    console.warn("No orphan Sanity assets.");
    return;
  }
  for (const asset of assets) console.warn(`${asset._id} ${asset._createdAt ?? ""}`);
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

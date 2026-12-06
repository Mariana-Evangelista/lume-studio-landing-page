import { writeClient } from "./client";
import { listOrphanAssets, pruneOrphanAssets } from "./assets";

async function main(): Promise<void> {
  const client = writeClient();
  const assets = await listOrphanAssets(client);
  const removed = await pruneOrphanAssets(client, assets);
  console.warn(
    removed.length > 0
      ? `Removed ${removed.length} orphan Sanity asset(s) after the grace period.`
      : "No orphan asset is old enough to prune.",
  );
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

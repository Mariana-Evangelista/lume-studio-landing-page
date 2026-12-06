import { checkMediaManifest } from "./media";

async function main(): Promise<void> {
  const result = await checkMediaManifest(process.cwd());
  if (result.success) {
    console.warn(`Media manifest check passed: ${result.checked.length} file(s).`);
    return;
  }
  console.error("Media manifest check failed:");
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

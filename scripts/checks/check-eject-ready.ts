import { checkEjectReady } from "../../src/engine/eject/eject-ready";

function parseRoot(args: string[]): string | undefined {
  const index = args.indexOf("--root");
  return index >= 0 ? args[index + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await checkEjectReady({ root: parseRoot(args) });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    console.warn(`Eject-ready: ${result.scanned.length} product files scanned, no workflow dependencies.`);
  } else {
    console.error("❌ Product code still depends on the workflow:");
    for (const violation of result.violations) {
      console.error(`  - ${violation.path}: ${violation.message}`);
    }
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

void main();

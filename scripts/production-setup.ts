import { readProductionSetup, formatProductionSetup } from "../src/engine/production/production-setup";

async function main(): Promise<void> {
  const setup = await readProductionSetup(process.cwd());
  if (!setup) {
    console.error("Could not read and validate page-spec.json.");
    process.exitCode = 1;
    return;
  }

  for (const line of formatProductionSetup(setup)) console.warn(line);
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

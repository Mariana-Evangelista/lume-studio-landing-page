import { scanCodeQuality } from "../../src/engine/checks/code-quality";

function parseRoot(args: string[]): string | undefined {
  const index = args.indexOf("--root");
  return index >= 0 ? args[index + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const result = await scanCodeQuality({ root: parseRoot(args) });

  if (args.includes("--json")) {
    console.warn(JSON.stringify(result, null, 2));
  } else if (result.success) {
    console.warn(
      `Code quality: ${result.scanned.length} product files scanned, no violations.`,
    );
  } else {
    console.error("❌ Product code does not meet the Astro output rules:");
    for (const violation of result.violations) {
      console.error(
        `  - ${violation.file}:${violation.line}:${violation.column} [${violation.rule}] ${violation.message}`,
      );
    }
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

void main();

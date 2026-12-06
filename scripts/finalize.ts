import { resolve } from "node:path";
import { finalizeSite } from "../src/engine/finalize/finalize";
import { formatProductionSetup, readProductionSetup } from "../src/engine/production/production-setup";

function parseRoot(args: string[]): string {
  const index = args.indexOf("--root");
  return resolve(index >= 0 ? (args[index + 1] ?? process.cwd()) : process.cwd());
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const result = await finalizeSite({
    root: parseRoot(args),
    skipGates: args.includes("--skip-gates"),
    updateBaselines: !args.includes("--no-baselines"),
    log: json ? () => undefined : (message) => console.warn(message),
  });

  if (json) {
    console.warn(JSON.stringify(result, null, 2));
  } else {
    console.warn("");
    for (const step of result.steps) {
      const status = step.skipped ? "SKIP" : step.ok ? "PASS" : "FAIL";
      console.warn(`${status} ${step.script} — ${step.label}`);
    }

    if (!result.readiness.success) {
      console.error("");
      console.error("❌ Product code still depends on the workflow:");
      for (const violation of result.readiness.violations) {
        console.error(`  - ${violation.path}: ${violation.message}`);
      }
    }

    if (!result.preserved) {
      console.error("");
      console.error(
        `❌ Workflow files were removed during finalize: ${result.missingMarkers.join(", ")}`,
      );
    }

    console.warn("");
    console.warn(
      result.success
        ? "✅ Site finalized: gates passed, baselines frozen, eject-ready."
        : `❌ Finalize failed:\n${result.errors.map((error) => `  - ${error}`).join("\n")}`,
    );

    if (result.success) {
      const setup = await readProductionSetup(process.cwd());
      if (setup) {
        for (const line of formatProductionSetup(setup)) console.warn(line);
      }
    }
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

void main();

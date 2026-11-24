import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { eject, formatEjectPlan } from "../src/engine/eject/eject";
import { checkEjectReady } from "../src/engine/eject/eject-ready";
import { buildEjectPlan, serializeEjectPlan } from "../src/engine/eject/plan";

function parseRoot(args: string[]): string {
  const index = args.indexOf("--root");
  return resolve(index >= 0 ? (args[index + 1] ?? process.cwd()) : process.cwd());
}

function assertCleanWorktree(root: string, allowDirty: boolean): void {
  if (allowDirty) return;

  let status: string;
  try {
    status = execFileSync("git", ["status", "--porcelain"], {
      cwd: root,
      encoding: "utf8",
    }).trim();
  } catch {
    return;
  }

  if (status.length > 0) {
    throw new Error(
      "Refusing a destructive eject on a dirty worktree. Commit the site first, run on a disposable clone, or pass --allow-dirty.",
    );
  }
}

function printReadiness(
  readiness: Awaited<ReturnType<typeof checkEjectReady>>,
): void {
  if (readiness.success) {
    console.warn(`Eject-ready: ${readiness.scanned.length} product files scanned.`);
    return;
  }

  console.warn("⚠️  Product code still depends on the workflow:");
  for (const violation of readiness.violations) {
    console.warn(`   - ${violation.path}: ${violation.message}`);
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const root = parseRoot(args);
  const dryRun =
    args.includes("--dry-run") || process.env.npm_config_dry_run === "true";
  const confirm = args.includes("--confirm");
  const allowDirty = args.includes("--allow-dirty");
  const json = args.includes("--json");

  const readiness = await checkEjectReady({ root });
  if (!json) printReadiness(readiness);

  if (dryRun) {
    const plan = await buildEjectPlan(root);
    if (json) {
      console.warn(
        JSON.stringify(
          { applied: false, plan: serializeEjectPlan(plan) },
          null,
          2,
        ),
      );
      return;
    }

    for (const line of formatEjectPlan(plan)) console.warn(line);
    console.warn("");
    console.warn("Dry run complete. No files were changed.");
    return;
  }

  if (!confirm) {
    console.error(
      "❌ Refusing to eject without --confirm. Run `npm run engine:eject -- --dry-run` first.",
    );
    process.exitCode = 1;
    return;
  }

  assertCleanWorktree(root, allowDirty);

  const result = await eject({
    root,
    confirm,
    log: json ? () => undefined : (message) => console.warn(message),
  });

  if (json) {
    console.warn(
      JSON.stringify(
        {
          applied: result.applied,
          plan: serializeEjectPlan(result.plan),
          removed: result.removed,
          rewritten: result.rewritten,
        },
        null,
        2,
      ),
    );
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

import { writeFile, rm, readdir, rmdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildEjectPlan, type EjectPlan, type EjectResult } from "./plan";
import { checkEjectReady } from "./eject-ready";

export type EjectOptions = {
  readonly root?: string;
  readonly dryRun?: boolean;
  readonly confirm?: boolean;
  readonly log?: (message: string) => void;
};

export function formatEjectPlan(plan: EjectPlan): string[] {
  const lines: string[] = [];

  lines.push(`Eject plan for ${plan.root}`);
  lines.push("");
  lines.push(`Remove (${plan.remove.length}):`);
  if (plan.remove.length === 0) lines.push("  (nothing)");
  for (const path of plan.remove) lines.push(`  - ${path}`);

  lines.push("");
  lines.push(`Rewrite (${plan.rewrites.length}):`);
  if (plan.rewrites.length === 0) lines.push("  (nothing)");
  for (const rewrite of plan.rewrites) {
    lines.push(`  - ${rewrite.path}`);
    for (const item of rewrite.summary) lines.push(`      ${item}`);
  }

  lines.push("");
  lines.push(`Keep (${plan.keep.length}):`);
  for (const path of plan.keep) lines.push(`  - ${path}`);

  lines.push("");
  lines.push(
    `Features: i18n=${plan.features.i18n ? "keep" : "absent"}, sanity=${
      plan.features.sanity ? "keep" : "absent"
    }, assets=${plan.features.assets ? "keep" : "absent"}`,
  );

  return lines;
}

async function removeEmptyDir(path: string): Promise<void> {
  const entries = await readdir(path).catch(() => null);
  if (entries && entries.length === 0) {
    await rmdir(path).catch(() => undefined);
  }
}

/**
 * Applies the eject. Dry runs build the plan and never touch the filesystem.
 * Real runs require an explicit confirmation and refuse to run while product
 * code still depends on workflow modules.
 */
export async function eject(options: EjectOptions = {}): Promise<EjectResult> {
  const root = resolve(options.root ?? process.cwd());
  const dryRun = options.dryRun ?? false;
  const log = options.log ?? (() => undefined);
  const plan = await buildEjectPlan(root);

  if (dryRun) {
    for (const line of formatEjectPlan(plan)) log(line);
    return { plan, applied: false, removed: [], rewritten: [] };
  }

  if (!options.confirm) {
    throw new Error(
      "Refusing to eject without confirmation. Re-run with --dry-run to inspect the plan, then pass --confirm.",
    );
  }

  const readiness = await checkEjectReady({ root });
  if (!readiness.success) {
    const details = readiness.violations
      .map((violation) => `${violation.path}: ${violation.message}`)
      .join("\n");
    throw new Error(
      `Eject aborted: product code still depends on the workflow.\n${details}`,
    );
  }

  const rewritten: string[] = [];
  for (const rewrite of plan.rewrites) {
    await writeFile(join(root, rewrite.path), rewrite.content, "utf8");
    rewritten.push(rewrite.path);
    log(`rewrote ${rewrite.path}`);
  }

  const removed: string[] = [];
  for (const path of plan.remove) {
    await rm(join(root, path), {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
    removed.push(path);
    log(`removed ${path}`);
  }

  await removeEmptyDir(join(root, "docs"));

  log(
    `Eject completed: ${removed.length} paths removed, ${rewritten.length} files rewritten.`,
  );

  return { plan, applied: true, removed, rewritten };
}

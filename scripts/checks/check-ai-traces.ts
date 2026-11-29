import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { scanAiTraces } from "../../src/engine/checks/ai-traces";
import { normalizePageSpec } from "../../src/engine/normalizers/page-spec-v2";

function parseRoot(args: string[]): string {
  const index = args.indexOf("--root");
  return resolve(index >= 0 ? args[index + 1]! : process.cwd());
}

async function main(): Promise<void> {
  const root = parseRoot(process.argv.slice(2));
  const pageSpecPath = join(root, "page-spec.json");

  let pageSpec: unknown;
  try {
    pageSpec = JSON.parse(await readFile(pageSpecPath, "utf8"));
  } catch (error: unknown) {
    console.error(`❌ Could not read ${pageSpecPath}: ${(error as Error).message}`);
    process.exitCode = 1;
    return;
  }

  const normalized = normalizePageSpec(pageSpec);
  if (!normalized.success) {
    console.error("❌ PageSpec is invalid:");
    for (const issue of normalized.errors) {
      console.error(`  - ${issue.path}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const result = await scanAiTraces(root, normalized.data);
  if (result.findings.length === 0) {
    console.warn(`AI traces: ${result.scanned.length} product files scanned, no findings.`);
    return;
  }

  console.error("❌ Product code contains generated or inconsistent traces:");
  for (const finding of result.findings) {
    console.error(
      `  - ${finding.file}:${finding.line}:${finding.column} [${finding.rule}] ${finding.reason}`,
    );
  }
  process.exitCode = 1;
}

void main();

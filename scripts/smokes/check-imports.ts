import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { PageSpecV2Schema } from "../../src/engine/schemas";
import {
  extractImportSpecifiers,
  getPackageName,
  walkSourceFiles,
} from "../../src/engine/checks/source-imports";

const SCAN_DIRS = [
  "src/components",
  "src/pages",
  "src/layouts",
  "src/static-data",
  "src/config",
  "src/i18n",
];

async function main(): Promise<void> {
  const root = process.cwd();
  const specPath = join(root, "page-spec.v2.example.json");
  const spec = PageSpecV2Schema.parse(JSON.parse(await readFile(specPath, "utf8")));
  const allowed = new Set(spec.libraries.allowed);
  const forbidden = new Set(spec.libraries.forbidden);
  const files = (
    await Promise.all(SCAN_DIRS.map((dir) => walkSourceFiles(join(root, dir))))
  ).flat();
  const violations: string[] = [];

  for (const file of files) {
    const content = await readFile(file, "utf8");
    const specifiers = extractImportSpecifiers(file, content);

    for (const specifier of specifiers) {
      const packageName = getPackageName(specifier);
      if (!packageName) {
        continue;
      }

      const location = relative(root, file);
      if (forbidden.has(packageName)) {
        violations.push(`${location}: forbidden library "${packageName}"`);
      } else if (!allowed.has(packageName)) {
        violations.push(`${location}: unapproved library "${packageName}"`);
      }
    }
  }

  if (violations.length > 0) {
    console.error("❌ Unauthorized imports found:");
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.warn("✅ All imports are allowed by libraries.allowed.");
}

void main();

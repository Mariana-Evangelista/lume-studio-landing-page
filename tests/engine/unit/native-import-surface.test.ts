import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import fg from "fast-glob";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

const SOURCE_PATTERNS = ["src/**/*.ts", "scripts/**/*.ts"];
const NAMED_IMPORT = /import\s+(type\s+)?\{([^}]+)\}\s+from\s+["']([^"']+)["']/g;
const PACKAGE_SPECIFIER = /^[a-z@][^:]*$/i;
const SKIPPED_SPECIFIER = /^(node:|\.{0,2}\/|#|[a-z]:[\\/])/i;

type MissingExport = {
  packageName: string;
  exportName: string;
  detail?: string;
};

const PROBE = `
const requirements = JSON.parse(process.env.NAMED_IMPORT_REQUIREMENTS ?? "{}");
const missing = [];
(async () => {
  for (const [packageName, exportNames] of Object.entries(requirements)) {
    try {
      const loaded = await import(packageName);
      const available = new Set(Object.keys(loaded));
      for (const exportName of exportNames) {
        if (!available.has(exportName)) missing.push({ packageName, exportName });
      }
    } catch (error) {
      missing.push({
        packageName,
        exportName: "*",
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }
  process.stdout.write(JSON.stringify(missing));
})();
`;

function parseNamedImports(source: string): Array<{ packageName: string; exportNames: string[] }> {
  const found: Array<{ packageName: string; exportNames: string[] }> = [];

  for (const match of source.matchAll(NAMED_IMPORT)) {
    if (match[1]) {
      continue;
    }

    const exportNames = match[2]
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0 && !entry.startsWith("type "))
      .map((entry) => entry.split(/\s+as\s+/)[0].trim())
      .filter((entry) => entry.length > 0);

    if (exportNames.length > 0) {
      found.push({ packageName: match[3], exportNames });
    }
  }

  return found;
}

async function collectRequirements(): Promise<Record<string, string[]>> {
  const files = await fg(SOURCE_PATTERNS, { dot: true });
  const requirements = new Map<string, Set<string>>();

  for (const file of files) {
    const source = await readFile(file, "utf8");

    for (const { packageName, exportNames } of parseNamedImports(source)) {
      if (!PACKAGE_SPECIFIER.test(packageName) || SKIPPED_SPECIFIER.test(packageName)) {
        continue;
      }

      const names = requirements.get(packageName) ?? new Set<string>();
      for (const exportName of exportNames) {
        names.add(exportName);
      }
      requirements.set(packageName, names);
    }
  }

  return Object.fromEntries(
    [...requirements].map(([packageName, names]) => [packageName, [...names]]),
  );
}

describe("native ESM import surface", () => {
  it("resolves every named import exposed by the loaded module", async () => {
    const requirements = await collectRequirements();

    const { stdout } = await execFileAsync(process.execPath, ["-e", PROBE], {
      cwd: process.cwd(),
      env: { ...process.env, NAMED_IMPORT_REQUIREMENTS: JSON.stringify(requirements) },
      maxBuffer: 10 * 1024 * 1024,
      timeout: 120_000,
    });

    const missing = JSON.parse(stdout.trim()) as MissingExport[];
    const detail = missing
      .map((entry) =>
        entry.exportName === "*"
          ? `${entry.packageName}: module failed to load (${entry.detail})`
          : `${entry.packageName}: missing named export "${entry.exportName}"`,
      )
      .join("\n");

    expect(missing, detail).toEqual([]);
  }, 150_000);
});

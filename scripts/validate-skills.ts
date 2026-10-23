import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { PageSpecSchema } from "../src/engine/schemas";
import validFixture from "../tests/fixtures/valid/landing-page-example.json" with { type: "json" };


const AGENT_WRITABLE_DIRS = [
  "src/components",
  "src/pages",
  "src/layouts",
];

const ALLOWED_EXTENSIONS = new Set([".astro", ".ts", ".tsx", ".js", ".jsx"]);

function isRelativeOrAlias(specifier: string): boolean {
  return (
    specifier.startsWith(".") ||
    specifier.startsWith("/") ||
    specifier.startsWith("@/") ||
    specifier.startsWith("~/")
  );
}

function isNodeBuiltin(specifier: string): boolean {
  return specifier.startsWith("node:");
}


function isAstroBuiltin(specifier: string): boolean {
  return specifier.startsWith("astro:");
}


function getPackageName(specifier: string): string | null {
  if (
    isRelativeOrAlias(specifier) ||
    isNodeBuiltin(specifier) ||
    isAstroBuiltin(specifier)
  ) {
    return null;
  }
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
}

function extractImports(content: string): string[] {
  const imports: string[] = [];
  const importRegex = /import\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;
  const requireRegex = /require\(\s*["']([^"']+)["']\s*\)/g;

  for (const regex of [importRegex, requireRegex]) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      imports.push(match[1]);
    }
  }

  return imports;
}

async function main() {
  const pageSpec = PageSpecSchema.parse(validFixture);
  const allowed = new Set(pageSpec.libraries.allowed);
  const forbidden = new Set(pageSpec.libraries.forbidden);

  const violations: { file: string; pkg: string; reason: string }[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }

      if (!ALLOWED_EXTENSIONS.has(extname(entry.name))) continue;

      const content = await readFile(fullPath, "utf-8");
      for (const specifier of extractImports(content)) {
        const pkg = getPackageName(specifier);
        if (!pkg) continue;

        if (forbidden.has(pkg)) {
          violations.push({
            file: relative(process.cwd(), fullPath),
            pkg,
            reason: "explicitly forbidden",
          });
        } else if (!allowed.has(pkg)) {
          violations.push({
            file: relative(process.cwd(), fullPath),
            pkg,
            reason: "not in libraries.allowed",
          });
        }
      }
    }
  }

  for (const dir of AGENT_WRITABLE_DIRS) {
    const absolute = join(process.cwd(), dir);
    if (!existsSync(absolute)) {
      console.log(`⏭  ${dir}/ does not exist — skipping.`);
      continue;
    }
    await walk(absolute);
  }

  if (violations.length > 0) {
    console.error("❌ Unauthorized imports found:\n");
    for (const v of violations) {
      console.error(`   ${v.file} → ${v.pkg} (${v.reason})`);
    }
    process.exit(1);
  }

  console.log("✅ All imports are allowed by libraries.allowed.");
}

main();
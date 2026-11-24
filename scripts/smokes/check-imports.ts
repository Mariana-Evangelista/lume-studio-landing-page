import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import ts from "typescript";
import { PageSpecV2Schema } from "../../src/engine/schemas";

const SCAN_DIRS = [
  "src/components",
  "src/pages",
  "src/layouts",
  "src/static-data",
  "src/config",
  "src/i18n",
];

const ALLOWED_EXTENSIONS = new Set([".astro", ".ts", ".tsx", ".js", ".jsx"]);

function isRelativeOrAlias(specifier: string): boolean {
  return (
    specifier.startsWith(".") ||
    specifier.startsWith("/") ||
    specifier.startsWith("@/") ||
    specifier.startsWith("~/") ||
    specifier.startsWith("node:") ||
    specifier.startsWith("astro:")
  );
}

function getPackageName(specifier: string): string | null {
  if (isRelativeOrAlias(specifier)) {
    return null;
  }

  const parts = specifier.split("/");
  if (specifier.startsWith("@")) {
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null;
  }

  return parts[0] ?? null;
}

function extractFromAst(file: string, content: string): string[] {
  const kind = file.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : file.endsWith(".jsx")
      ? ts.ScriptKind.JSX
      : file.endsWith(".ts")
        ? ts.ScriptKind.TS
        : ts.ScriptKind.JS;

  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, kind);
  const specifiers = new Set<string>();

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.add(node.moduleSpecifier.text);
    }

    if (ts.isCallExpression(node)) {
      const [first] = node.arguments;
      if (
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
        first &&
        ts.isStringLiteral(first)
      ) {
        specifiers.add(first.text);
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(source);
  return [...specifiers];
}

function extractFromAstro(content: string): string[] {
  const pattern =
    /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)/g;
  const specifiers = new Set<string>();

  for (const match of content.matchAll(pattern)) {
    const specifier = match[1] ?? match[2];
    if (specifier) {
      specifiers.add(specifier);
    }
  }

  return [...specifiers];
}

async function walk(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await walk(path)));
      } else if (ALLOWED_EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf(".")))) {
        files.push(path);
      }
    }

    return files;
  } catch {
    return [];
  }
}

async function main(): Promise<void> {
  const root = process.cwd();
  const specPath = join(root, "page-spec.v2.example.json");
  const spec = PageSpecV2Schema.parse(JSON.parse(await readFile(specPath, "utf8")));
  const allowed = new Set(spec.libraries.allowed);
  const forbidden = new Set(spec.libraries.forbidden);
  const files = (await Promise.all(SCAN_DIRS.map((dir) => walk(join(root, dir))))).flat();
  const violations: string[] = [];

  for (const file of files) {
    const content = await readFile(file, "utf8");
    const specifiers = file.endsWith(".astro")
      ? extractFromAstro(content)
      : extractFromAst(file, content);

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

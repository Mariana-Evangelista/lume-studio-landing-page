import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

export const SOURCE_EXTENSIONS = new Set([
  ".astro",
  ".cjs",
  ".js",
  ".jsx",
  ".mjs",
  ".ts",
  ".tsx",
]);

function scriptKindFor(file: string): ts.ScriptKind {
  if (file.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (file.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (file.endsWith(".ts")) return ts.ScriptKind.TS;
  if (file.endsWith(".mjs") || file.endsWith(".cjs")) return ts.ScriptKind.JS;
  return ts.ScriptKind.JS;
}

function extractFromAst(file: string, content: string): string[] {
  const source = ts.createSourceFile(
    file,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(file),
  );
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

export function extractImportSpecifiers(file: string, content: string): string[] {
  return file.endsWith(".astro")
    ? extractFromAstro(content)
    : extractFromAst(file, content);
}

/**
 * Recursively collects importable source files, skipping ignored directories.
 * Missing directories are treated as empty so feature-conditional folders are
 * safe to scan.
 */
export async function walkSourceFiles(
  dir: string,
  options: { skipDirs?: ReadonlySet<string> } = {},
): Promise<string[]> {
  const skipDirs = options.skipDirs ?? new Set<string>();

  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
      const path = join(dir, entry.name);

      if (entry.isDirectory()) {
        if (skipDirs.has(path)) continue;
        files.push(...(await walkSourceFiles(path, { skipDirs })));
      } else if (SOURCE_EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf(".")))) {
        files.push(path);
      }
    }

    return files;
  } catch {
    return [];
  }
}

export async function readImportSpecifiers(file: string): Promise<string[]> {
  return extractImportSpecifiers(file, await readFile(file, "utf8"));
}

export function isRelativeOrAlias(specifier: string): boolean {
  return (
    specifier.startsWith(".") ||
    specifier.startsWith("/") ||
    specifier.startsWith("@/") ||
    specifier.startsWith("~/") ||
    specifier.startsWith("node:") ||
    specifier.startsWith("astro:")
  );
}

export function getPackageName(specifier: string): string | null {
  if (isRelativeOrAlias(specifier)) {
    return null;
  }

  const parts = specifier.split("/");
  if (specifier.startsWith("@")) {
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null;
  }

  return parts[0] ?? null;
}

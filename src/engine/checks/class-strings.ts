import ts from "typescript";

export type ClassString = {
  readonly value: string;
  readonly offset: number;
};

const CLASS_NAMES = new Set(["class", "className", "class:list", "classList"]);
const CLASS_FUNCTIONS = new Set([
  "cn",
  "clsx",
  "classNames",
  "classnames",
  "twMerge",
  "twJoin",
  "cva",
]);
const ATTRIBUTE_PATTERN = /\b(?:class|className|class:list)\s*=\s*/g;
const QUOTED_PATTERN = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;

function collectQuotedStrings(content: string, baseOffset: number): ClassString[] {
  const strings: ClassString[] = [];
  let match: RegExpExecArray | null;

  QUOTED_PATTERN.lastIndex = 0;
  while ((match = QUOTED_PATTERN.exec(content)) !== null) {
    const value = match[1] ?? match[2] ?? match[3] ?? "";
    if (value.trim().length === 0) continue;
    strings.push({ value, offset: baseOffset + match.index });
  }

  return strings;
}

function skipString(content: string, start: number): number {
  const quote = content[start];
  let index = start + 1;

  while (index < content.length) {
    if (content[index] === "\\") {
      index += 2;
      continue;
    }
    if (content[index] === quote) return index + 1;
    index += 1;
  }

  return content.length;
}

function findClosingBrace(content: string, openIndex: number): number {
  let depth = 0;
  let index = openIndex;

  while (index < content.length) {
    const char = content[index];

    if (char === '"' || char === "'" || char === "`") {
      index = skipString(content, index);
      continue;
    }

    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }

    index += 1;
  }

  return -1;
}

function collectMarkupClassStrings(content: string): ClassString[] {
  const strings: ClassString[] = [];
  let match: RegExpExecArray | null;

  ATTRIBUTE_PATTERN.lastIndex = 0;
  while ((match = ATTRIBUTE_PATTERN.exec(content)) !== null) {
    const valueStart = match.index + match[0].length;
    const quote = content[valueStart];

    if (quote === '"' || quote === "'") {
      const end = skipString(content, valueStart);
      const value = content.slice(valueStart + 1, end - 1);
      if (value.trim().length > 0) strings.push({ value, offset: valueStart + 1 });
      continue;
    }

    if (quote === "{") {
      const end = findClosingBrace(content, valueStart);
      if (end < 0) continue;
      const expression = content.slice(valueStart + 1, end);
      strings.push(...collectQuotedStrings(expression, valueStart + 1));
    }
  }

  return strings;
}

function normalizeClassName(name: string): string {
  return name.replace(/^["'`]|["'`]$/g, "");
}

function classFunctionName(callee: string): string {
  return callee.split(".").at(-1) ?? callee;
}

function collectNodeStrings(
  node: ts.Node,
  source: ts.SourceFile,
  baseOffset: number,
  strings: ClassString[],
): void {
  const push = (value: string, start: number): void => {
    if (value.trim().length === 0) return;
    strings.push({ value, offset: baseOffset + start });
  };

  const visit = (current: ts.Node): void => {
    if (ts.isStringLiteralLike(current)) {
      push(current.text, current.getStart(source));
    } else if (
      current.kind === ts.SyntaxKind.TemplateHead ||
      current.kind === ts.SyntaxKind.TemplateMiddle ||
      current.kind === ts.SyntaxKind.TemplateTail
    ) {
      push((current as ts.TemplateLiteralLikeNode).text, current.getStart(source));
    }

    ts.forEachChild(current, visit);
  };

  visit(node);
}

export function collectTsClassStrings(
  content: string,
  fileName: string,
  baseOffset = 0,
): ClassString[] {
  const scriptKind =
    fileName.endsWith(".tsx") || fileName.endsWith(".jsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(
    fileName || "module.ts",
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  const strings: ClassString[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(source);
      if (CLASS_NAMES.has(name) && node.initializer) {
        collectNodeStrings(node.initializer, source, baseOffset, strings);
      }
    } else if (ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node)) {
      const name = normalizeClassName(node.name.getText(source));
      if (CLASS_NAMES.has(name) && node.initializer) {
        collectNodeStrings(node.initializer, source, baseOffset, strings);
      }
    } else if (ts.isVariableDeclaration(node) && node.initializer) {
      const name = normalizeClassName(node.name.getText(source));
      if (CLASS_NAMES.has(name)) {
        collectNodeStrings(node.initializer, source, baseOffset, strings);
      }
    } else if (ts.isCallExpression(node)) {
      if (CLASS_FUNCTIONS.has(classFunctionName(node.expression.getText(source)))) {
        for (const argument of node.arguments) {
          collectNodeStrings(argument, source, baseOffset, strings);
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(source);
  return strings;
}

function findFrontmatter(content: string): { start: number; end: number } | undefined {
  const opening = /^(?:\uFEFF)?[ \t]*---[ \t]*(?:\r?\n|$)/.exec(content);
  if (!opening) return undefined;

  const start = opening[0].length;
  const closing = /(?:^|\r?\n)[ \t]*---[ \t]*(?=\r?\n|$)/g;
  closing.lastIndex = start;
  const match = closing.exec(content);
  if (!match) return undefined;

  return { start, end: match.index + match[0].indexOf("---") };
}

function dedupe(strings: ClassString[]): ClassString[] {
  const seen = new Set<string>();
  return strings.filter((entry) => {
    const key = `${entry.offset}:${entry.value}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function collectClassStrings(
  content: string,
  fileName: string,
  extension: string,
): ClassString[] {
  if (extension === ".astro") {
    const strings = collectMarkupClassStrings(content);
    const frontmatter = findFrontmatter(content);

    if (frontmatter) {
      const body = content.slice(frontmatter.start, frontmatter.end);
      strings.push(...collectTsClassStrings(body, `${fileName}.ts`, frontmatter.start));
    }

    const scriptPattern = /<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi;
    let match: RegExpExecArray | null;
    while ((match = scriptPattern.exec(content)) !== null) {
      const body = match[1] ?? "";
      const bodyStart = match.index + match[0].indexOf(">") + 1;
      strings.push(...collectTsClassStrings(body, `${fileName}.ts`, bodyStart));
    }

    return dedupe(strings);
  }

  if (extension === ".ts" || extension === ".tsx" || extension === ".js" || extension === ".jsx") {
    return dedupe(collectTsClassStrings(content, fileName));
  }

  return dedupe(collectMarkupClassStrings(content));
}

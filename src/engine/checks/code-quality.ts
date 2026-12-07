import { readFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import fg from "fast-glob";
import ts from "typescript";
import { collectClassStrings } from "./class-strings";
import { resolveClassToken, splitClassTokens } from "./tailwind-canonical";
import { parseThemeCss, type TailwindTheme } from "./tailwind-theme";

export type CodeQualityViolation = {
  file: string;
  rule: string;
  line: number;
  column: number;
  message: string;
  snippet: string;
};

export type CodeQualityResult = {
  success: boolean;
  violations: CodeQualityViolation[];
  warnings: CodeQualityViolation[];
  scanned: string[];
  excluded: string[];
};

export type CodeQualityOptions = {
  root?: string;
  files?: readonly string[];
};

export const PRODUCT_CODE_GLOBS = [
  "src/{components,layouts,pages,scripts,sanity,static-data,config,i18n,styles,assets}/**/*.{astro,ts,tsx,js,jsx,css,html}",
  "tests/{project,utils}/**/*.{astro,ts,tsx,js,jsx,css,html}",
] as const;

export const PRODUCT_STYLE_FILE = "src/styles/global.css";

export const PORTUGUESE_IDENTIFIER_STOPLIST = new Set([
  "aberto",
  "altura",
  "ativo",
  "borda",
  "botao",
  "branco",
  "cabecalho",
  "campo",
  "cartao",
  "cinza",
  "conteudo",
  "cor",
  "depoimento",
  "descricao",
  "endereco",
  "erro",
  "espaco",
  "fechado",
  "fechar",
  "fonte",
  "formulario",
  "fundo",
  "grade",
  "grande",
  "hora",
  "icone",
  "imagem",
  "largura",
  "linha",
  "lista",
  "margem",
  "mensagem",
  "mostrar",
  "navegacao",
  "nome",
  "numero",
  "pagina",
  "pequeno",
  "pergunta",
  "peso",
  "preco",
  "preto",
  "principal",
  "resposta",
  "rodape",
  "rotulo",
  "secao",
  "secundario",
  "sombra",
  "subtitulo",
  "tamanho",
  "telefone",
  "texto",
  "titulo",
]);

const SOURCE_EXTENSIONS = new Set([".astro", ".ts", ".tsx", ".js", ".jsx", ".css", ".html"]);
const TS_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);
const JSX_EXTENSIONS = new Set([".tsx", ".jsx"]);

const PX_PATTERN = /\b\d+(?:\.\d+)?px\b/gi;
const ARBITRARY_PX_PATTERN = /\[[^\]\n]*?\b\d+(?:\.\d+)?px\b[^\]\n]*?\]/gi;
const INLINE_STYLE_PATTERN = /\sstyle\s*=\s*(?:"|'|\{)/i;
const INLINE_HANDLER_PATTERN = /\son[a-z]+\s*=\s*(?:"|'|\{)/i;
const SET_HTML_PATTERN = /\bset:html\s*=/gi;
const CLIENT_ONLY_PATTERN = /\bclient:only\b/gi;
const PRERENDER_FALSE_PATTERN = /\bprerender\s*=\s*false\b/g;
const STYLE_TAG_PATTERN = /<style\b/i;
const SCRIPT_TAG_PATTERN = /<script\b/i;
const IMAGE_TAG_PATTERN = /<img\b[^>]*>/i;
const ATTRIBUTE_NAME_PATTERN = /\s([a-zA-Z_][\w:-]*)\s*=/g;
const CLASS_OR_ID_PATTERN = /\s(?:class|id)\s*=\s*["']([^"']+)["']/gi;
const COPY_FILE_PATTERN = /^src\/static-data\/(?:[^/]+\/)?site-content\.ts$/;
const SECTION_FILE_PATTERN = /^src\/components\/sections\/([^/]+)\/(.+)$/;
const STYLE_MODULE_PATTERN = /^src\/components\/(?:.+\/)?[^/]+-styles?\.(?:ts|tsx|js|jsx)$/;
const MEDIA_EXTENSIONS = new Set([
  ".avif",
  ".gif",
  ".ico",
  ".jpeg",
  ".jpg",
  ".mov",
  ".mp4",
  ".otf",
  ".png",
  ".svg",
  ".ttf",
  ".webm",
  ".webp",
  ".woff",
  ".woff2",
]);

type Locator = (offset: number) => { line: number; column: number };

type CommentRange = { start: number; end: number };

function createLocator(content: string): Locator {
  const starts = [0];
  for (let index = 0; index < content.length; index += 1) {
    if (content[index] === "\n") starts.push(index + 1);
  }

  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      if (starts[middle]! <= offset) {
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    const line = Math.max(0, high);
    return { line: line + 1, column: offset - starts[line]! + 1 };
  };
}

function lineSnippet(content: string, offset: number): string {
  const start = content.lastIndexOf("\n", offset - 1) + 1;
  const end = content.indexOf("\n", offset);
  const line = content.slice(start, end < 0 ? content.length : end).trim();
  return line.length > 180 ? `${line.slice(0, 177)}...` : line;
}

function relativeFile(root: string, file: string): string {
  return relative(root, file).replaceAll("\\", "/");
}

function scannerLanguage(file: string): ts.LanguageVariant {
  const extension = file.slice(file.lastIndexOf("."));
  return JSX_EXTENSIONS.has(extension) ? ts.LanguageVariant.JSX : ts.LanguageVariant.Standard;
}

function collectTsComments(
  content: string,
  file: string,
  offset: number,
): Array<CommentRange & { text: string }> {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, scannerLanguage(file), content);
  const comments: Array<CommentRange & { text: string }> = [];

  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    const kind = scanner.getToken();
    if (
      kind !== ts.SyntaxKind.SingleLineCommentTrivia &&
      kind !== ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      continue;
    }

    comments.push({
      start: offset + scanner.getTokenStart(),
      end: offset + scanner.getTokenEnd(),
      text: scanner.getTokenText(),
    });
  }

  return comments;
}

function collectCssComments(content: string, offset: number): CommentRange[] {
  const comments: CommentRange[] = [];
  let index = 0;

  while (index < content.length) {
    const char = content[index];
    if (char === "'" || char === '"') {
      const quote = char;
      index += 1;
      while (index < content.length) {
        if (content[index] === "\\") {
          index += 2;
          continue;
        }
        if (content[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }

    if (char === "/" && content[index + 1] === "*") {
      const start = index;
      const end = content.indexOf("*/", index + 2);
      const finish = end < 0 ? content.length : end + 2;
      comments.push({ start: offset + start, end: offset + finish });
      index = finish;
      continue;
    }

    index += 1;
  }

  return comments;
}

function collectHtmlComments(content: string, offset: number): CommentRange[] {
  const comments: CommentRange[] = [];
  const pattern = /<!--[\s\S]*?-->/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(content)) !== null) {
    comments.push({
      start: offset + match.index,
      end: offset + match.index + match[0].length,
    });
  }

  return comments;
}

function collectAstroExpressionComments(content: string, offset: number): CommentRange[] {
  const comments: CommentRange[] = [];
  const pattern = /\{\/\*[\s\S]*?\*\/\}/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(content)) !== null) {
    comments.push({
      start: offset + match.index,
      end: offset + match.index + match[0].length,
    });
  }

  return comments;
}

function isInside(offset: number, ranges: readonly CommentRange[]): boolean {
  return ranges.some((range) => offset >= range.start && offset < range.end);
}

function findFrontmatter(content: string): CommentRange | undefined {
  const opening = /^(?:\uFEFF)?[ \t]*---[ \t]*(?:\r?\n|$)/.exec(content);
  if (!opening) return undefined;

  const start = opening[0].length;
  const closing = /(?:^|\r?\n)[ \t]*---[ \t]*(?=\r?\n|$)/g;
  closing.lastIndex = start;
  const match = closing.exec(content);
  if (!match) return undefined;

  const closeStart = match.index + match[0].indexOf("---");
  return { start, end: closeStart };
}

type Tag = { text: string; start: number };

function collectTags(content: string): Tag[] {
  const tags: Tag[] = [];
  const pattern = /<[a-zA-Z][^>]*>/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(content)) !== null) {
    tags.push({ text: match[0], start: match.index });
  }

  return tags;
}

function isJsonLdAttribute(content: string, offset: number): boolean {
  const open = content.lastIndexOf("<", offset);
  if (open < 0) return false;
  const close = content.indexOf(">", offset);
  if (close < 0) return false;
  return /application\/ld\+json/i.test(content.slice(open, close + 1));
}

function identifierWords(identifier: string): string[] {
  return identifier
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .map((word) =>
      word
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase(),
    )
    .filter(Boolean);
}

function collectIdentifiers(
  content: string,
  file: string,
  offset: number,
): Array<{ name: string; start: number }> {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, scannerLanguage(file), content);
  const identifiers: Array<{ name: string; start: number }> = [];

  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    if (scanner.getToken() !== ts.SyntaxKind.Identifier) continue;
    identifiers.push({
      name: scanner.getTokenText(),
      start: offset + scanner.getTokenStart(),
    });
  }

  return identifiers;
}

function scanClassValues(
  content: string,
  file: string,
  extension: string,
  push: (rule: string, offset: number, message: string) => void,
  warn: (rule: string, offset: number, message: string) => void,
  theme: TailwindTheme,
): void {
  for (const classString of collectClassStrings(content, file, extension)) {
    for (const { token, offset } of splitClassTokens(classString.value)) {
      const result = resolveClassToken(token, theme);

      if (result.status === "canonical") {
        push(
          "no-arbitrary-value",
          classString.offset + offset,
          `Arbitrary value "${token}" duplicates the canonical utility "${result.suggestion}". Use "${result.suggestion}" instead.`,
        );
        continue;
      }

      if (result.status === "warning") {
        warn(
          "non-canonical-arbitrary",
          classString.offset + offset,
          `Arbitrary value "${token}" has no canonical Tailwind utility (${result.reason}). Keep it only when the design needs that exact value.`,
        );
      }
    }
  }
}

function scanPx(
  content: string,
  push: (rule: string, offset: number, message: string) => void,
): void {
  const arbitraryRanges: CommentRange[] = [];
  let match: RegExpExecArray | null;

  ARBITRARY_PX_PATTERN.lastIndex = 0;
  while ((match = ARBITRARY_PX_PATTERN.exec(content)) !== null) {
    arbitraryRanges.push({ start: match.index, end: match.index + match[0].length });
    push(
      "no-arbitrary-px",
      match.index,
      `Arbitrary Tailwind value "${match[0].slice(0, 80)}" uses px; use a canonical utility or a relative unit.`,
    );
  }

  PX_PATTERN.lastIndex = 0;
  while ((match = PX_PATTERN.exec(content)) !== null) {
    if (isInside(match.index, arbitraryRanges)) continue;
    push(
      "no-px-unit",
      match.index,
      `Found "${match[0]}"; use rem, em, %, vw, vh, clamp(), or a canonical Tailwind utility.`,
    );
  }
}

function scanIdentifiers(
  content: string,
  file: string,
  offset: number,
  push: (rule: string, offset: number, message: string) => void,
): void {
  for (const identifier of collectIdentifiers(content, file, offset)) {
    const words = identifierWords(identifier.name);
    const match = words.find((word) => PORTUGUESE_IDENTIFIER_STOPLIST.has(word));
    if (!match) continue;
    push(
      "portuguese-identifier",
      identifier.start,
      `Identifier "${identifier.name}" uses the non-English word "${match}". Use an English, semantic name.`,
    );
  }
}

function scanTagIdentifiers(
  tag: string,
  tagStart: number,
  push: (rule: string, offset: number, message: string) => void,
): void {
  let match: RegExpExecArray | null;
  ATTRIBUTE_NAME_PATTERN.lastIndex = 0;
  while ((match = ATTRIBUTE_NAME_PATTERN.exec(tag)) !== null) {
    const name = match[1] ?? "";
    const word = identifierWords(name).find((part) => PORTUGUESE_IDENTIFIER_STOPLIST.has(part));
    if (!word) continue;
    push(
      "portuguese-identifier",
      tagStart + match.index,
      `Attribute "${name}" uses the non-English word "${word}". Use an English, semantic name.`,
    );
  }

  CLASS_OR_ID_PATTERN.lastIndex = 0;
  while ((match = CLASS_OR_ID_PATTERN.exec(tag)) !== null) {
    const value = match[1] ?? "";
    for (const token of value.split(/\s+/)) {
      if (!token || token.includes(":") || token.startsWith("[") || token.startsWith("/")) {
        continue;
      }
      const word = identifierWords(token).find((part) => PORTUGUESE_IDENTIFIER_STOPLIST.has(part));
      if (!word) continue;
      push(
        "portuguese-identifier",
        tagStart + match.index,
        `Class or id "${token}" uses the non-English word "${word}". Use an English, semantic name.`,
      );
    }
  }
}

function scanTags(
  content: string,
  push: (rule: string, offset: number, message: string) => void,
): void {
  for (const tag of collectTags(content)) {
    scanTagIdentifiers(tag.text, tag.start, push);

    if (STYLE_TAG_PATTERN.test(tag.text)) {
      push(
        "no-style-tag",
        tag.start,
        "Do not use <style> blocks; add utilities to the markup and tokens to src/styles/global.css.",
      );
    }

    if (SCRIPT_TAG_PATTERN.test(tag.text)) {
      const isJsonLd = /application\/ld\+json/i.test(tag.text);
      const hasSrc = /\ssrc\s*=/.test(tag.text);
      if (!isJsonLd && !hasSrc) {
        push(
          "no-inline-script",
          tag.start,
          "Do not inline scripts; move behavior into the component's scripts/ directory or a cross-page module under src/scripts.",
        );
      }
    }

    if (INLINE_STYLE_PATTERN.test(tag.text)) {
      push(
        "no-inline-style",
        tag.start,
        'Do not use style="" or style={...}; use Tailwind utilities and @theme tokens.',
      );
    }

    if (INLINE_HANDLER_PATTERN.test(tag.text)) {
      push(
        "no-inline-event-handler",
        tag.start,
        "Do not use inline event handlers; add an accessible module listener under the component's scripts/ directory or src/scripts.",
      );
    }

    if (IMAGE_TAG_PATTERN.test(tag.text)) {
      const src = /\ssrc\s*=\s*["']([^"']+)["']/i.exec(tag.text)?.[1];
      if (src && !/^(?:https?:|data:|\/\/)/i.test(src) && !src.startsWith("{")) {
        push(
          "prefer-astro-image",
          tag.start,
          `Local image "${src}" should use astro:assets Image instead of a raw <img>.`,
        );
      }
    }
  }
}

function scanScriptsAndStyles(
  content: string,
  addComments: (ranges: CommentRange[]) => void,
  addIdentifierScope: (body: string, offset: number, file: string) => void,
): void {
  const scriptPattern = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptPattern.exec(content)) !== null) {
    const tag = match[0];
    const bodyStart = match.index + tag.indexOf(">") + 1;
    const body = tag.slice(tag.indexOf(">") + 1, tag.lastIndexOf("</script"));
    const isJsonLd = /application\/ld\+json/i.test(tag.slice(0, tag.indexOf(">")));
    if (isJsonLd) continue;
    addComments(collectTsComments(body, "", bodyStart));
    addIdentifierScope(body, bodyStart, "");
  }

  const stylePattern = /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;
  while ((match = stylePattern.exec(content)) !== null) {
    const tag = match[0];
    const bodyStart = match.index + tag.indexOf(">") + 1;
    const body = tag.slice(tag.indexOf(">") + 1, tag.lastIndexOf("</style"));
    addComments(collectCssComments(body, bodyStart));
  }
}

function scanAstro(
  content: string,
  file: string,
  push: (rule: string, offset: number, message: string) => void,
): void {
  const frontmatter = findFrontmatter(content);
  const handledRanges: CommentRange[] = frontmatter ? [frontmatter] : [];
  const comments: CommentRange[] = [];

  if (frontmatter) {
    const body = content.slice(frontmatter.start, frontmatter.end);
    comments.push(...collectTsComments(body, file, frontmatter.start));
    scanIdentifiers(body, file, frontmatter.start, push);
  }

  scanScriptsAndStyles(
    content,
    (ranges) => comments.push(...ranges),
    (body, start, scopeFile) => scanIdentifiers(body, scopeFile || file, start, push),
  );

  for (const tag of collectTags(content)) {
    if (STYLE_TAG_PATTERN.test(tag.text)) {
      const closing = content.indexOf("</style", tag.start);
      const openEnd = content.indexOf(">", tag.start);
      if (openEnd >= 0) {
        const end = closing < 0 ? content.length : closing;
        handledRanges.push({ start: openEnd + 1, end });
      }
    }

    if (SCRIPT_TAG_PATTERN.test(tag.text)) {
      const closing = content.indexOf("</script", tag.start);
      const openEnd = content.indexOf(">", tag.start);
      if (openEnd >= 0) {
        const end = closing < 0 ? content.length : closing;
        handledRanges.push({ start: openEnd + 1, end });
      }
    }
  }

  for (const range of collectHtmlComments(content, 0)) {
    if (!isInside(range.start, handledRanges)) comments.push(range);
  }
  for (const range of collectAstroExpressionComments(content, 0)) {
    if (!isInside(range.start, handledRanges)) comments.push(range);
  }

  for (const comment of comments) {
    push(
      "no-comment",
      comment.start,
      "Remove comments from product code; use clear English names instead.",
    );
  }

  let setHtml: RegExpExecArray | null;
  SET_HTML_PATTERN.lastIndex = 0;
  while ((setHtml = SET_HTML_PATTERN.exec(content)) !== null) {
    if (isJsonLdAttribute(content, setHtml.index)) continue;
    push(
      "no-set-html",
      setHtml.index,
      "Do not use set:html; render typed values or use a component. JSON-LD script data is the only allowed exception.",
    );
  }

  let match: RegExpExecArray | null;
  const allowsClientOnly = /[\\/]src[\\/]pages[\\/]preview[\\/]/.test(file);
  CLIENT_ONLY_PATTERN.lastIndex = 0;
  while (!allowsClientOnly && (match = CLIENT_ONLY_PATTERN.exec(content)) !== null) {
    push(
      "no-client-only",
      match.index,
      "Do not use client:only; render static Astro HTML and hydrate only the interactive island.",
    );
  }

  PRERENDER_FALSE_PATTERN.lastIndex = 0;
  while ((match = PRERENDER_FALSE_PATTERN.exec(content)) !== null) {
    push(
      "no-static-render-disable",
      match.index,
      "Keep output static; do not disable prerendering unless the PageSpec requires a server route.",
    );
  }
}

function scanScriptFile(
  content: string,
  file: string,
  push: (rule: string, offset: number, message: string) => void,
): void {
  for (const comment of collectTsComments(content, file, 0)) {
    push(
      "no-comment",
      comment.start,
      "Remove comments from product code; use clear English names instead.",
    );
  }

  scanIdentifiers(content, file, 0, push);
  scanTags(content, push);

  let setHtml: RegExpExecArray | null;
  SET_HTML_PATTERN.lastIndex = 0;
  while ((setHtml = SET_HTML_PATTERN.exec(content)) !== null) {
    if (isJsonLdAttribute(content, setHtml.index)) continue;
    push(
      "no-set-html",
      setHtml.index,
      "Do not use set:html; render typed values or use a component.",
    );
  }
}

async function readTheme(root: string): Promise<TailwindTheme> {
  const content = await readFile(resolve(root, PRODUCT_STYLE_FILE), "utf8").catch(() => "");
  return parseThemeCss(content);
}

function structureViolation(file: string, rule: string, message: string): CodeQualityViolation {
  return { file, rule, line: 1, column: 1, message, snippet: "" };
}

const SECTION_IMPORT_PATTERN = /(?:import|export)\s+(?:[^"'`]*?\s+from\s+)?["'](\.[^"'`]+)["']/g;

async function scanSectionImports(root: string): Promise<CodeQualityViolation[]> {
  const files = await fg("src/components/**/*", {
    cwd: root,
    absolute: true,
    onlyFiles: true,
    ignore: ["node_modules/**", "dist/**", ".astro/**", ".mastra/**", ".workflow/**"],
  });
  const violations: CodeQualityViolation[] = [];

  for (const file of files) {
    const relativePath = relativeFile(root, file);
    const match = SECTION_FILE_PATTERN.exec(relativePath);
    if (!match) continue;

    const sectionId = match[1]!;
    const extension = relativePath.slice(relativePath.lastIndexOf("."));
    if (!TS_EXTENSIONS.has(extension) && extension !== ".astro") continue;

    const content = await readFile(file, "utf8");
    SECTION_IMPORT_PATTERN.lastIndex = 0;
    let imported: RegExpExecArray | null;
    while ((imported = SECTION_IMPORT_PATTERN.exec(content)) !== null) {
      const specifier = imported[1]!;
      const target = relative(root, resolve(dirname(file), specifier)).replaceAll("\\", "/");
      const targetSection = /^src\/components\/sections\/([^/]+)\//.exec(target)?.[1];
      if (!targetSection || targetSection === sectionId) continue;

      const line = content.slice(0, imported.index).split("\n").length;
      violations.push({
        file: relativePath,
        rule: "section-boundary",
        line,
        column: 1,
        message:
          "Do not import another section's internals. Move shared code to src/components/ui or shared media to src/assets/shared.",
        snippet: imported[0],
      });
    }
  }

  return violations;
}

async function scanComponentStructure(root: string): Promise<CodeQualityViolation[]> {
  const files = await fg("src/components/**/*", {
    cwd: root,
    absolute: true,
    onlyFiles: true,
    ignore: ["node_modules/**", "dist/**", ".astro/**", ".mastra/**", ".workflow/**"],
  });
  const violations: CodeQualityViolation[] = [];

  for (const file of files) {
    const relativePath = relativeFile(root, file);
    if (relativePath === "src/components/sections/SectionPlaceholder.astro") continue;

    const extension = relativePath.slice(relativePath.lastIndexOf("."));

    if (MEDIA_EXTENSIONS.has(extension)) {
      violations.push(
        structureViolation(
          relativePath,
          "component-asset-location",
          "Move media out of src/components: use src/assets/<section>/ for section assets or src/assets/shared/ for assets shared by multiple sections.",
        ),
      );
      continue;
    }

    if (STYLE_MODULE_PATTERN.test(relativePath)) {
      violations.push(
        structureViolation(
          relativePath,
          "no-style-module",
          "Do not create style modules; keep Tailwind classes in the component or use tokens in src/styles/global.css.",
        ),
      );
      continue;
    }

    if (extension === ".css") {
      violations.push(
        structureViolation(
          relativePath,
          "no-extra-css",
          "src/styles/global.css is the only product CSS file. Move styles to it or use Tailwind utilities.",
        ),
      );
      continue;
    }

    const match = SECTION_FILE_PATTERN.exec(relativePath);
    if (!match) continue;

    const sectionId = match[1]!;
    const rest = match[2]!;
    const folder = rest.includes("/") ? rest.slice(0, rest.indexOf("/")) : "";

    if (!folder) {
      if (rest === "index.astro") continue;
      if (extension === ".astro") {
        violations.push(
          structureViolation(
            relativePath,
            "section-structure",
            `Keep only index.astro at the root of src/components/sections/${sectionId}; move ${rest} into components/.`,
          ),
        );
        continue;
      }
      if (TS_EXTENSIONS.has(extension)) {
        violations.push(
          structureViolation(
            relativePath,
            "section-script-location",
            `Move ${rest} into src/components/sections/${sectionId}/scripts/.`,
          ),
        );
      }
      continue;
    }

    if (TS_EXTENSIONS.has(extension) && folder !== "scripts") {
      violations.push(
        structureViolation(
          relativePath,
          "section-script-location",
          `Move TypeScript modules into src/components/sections/${sectionId}/scripts/; components/ is for rendered subcomponents.`,
        ),
      );
    }
  }

  return violations;
}

function dedupeViolations(violations: CodeQualityViolation[]): CodeQualityViolation[] {
  const seen = new Map<string, CodeQualityViolation>();
  for (const violation of violations) {
    const key = [violation.file, violation.rule, violation.line, violation.column].join("\0");
    if (!seen.has(key)) seen.set(key, violation);
  }
  return [...seen.values()];
}

export async function scanCodeQuality(
  options: CodeQualityOptions = {},
): Promise<CodeQualityResult> {
  const root = resolve(options.root ?? process.cwd());
  const theme = await readTheme(root);
  const files = options.files
    ? [...options.files]
    : await fg([...PRODUCT_CODE_GLOBS], {
        cwd: root,
        absolute: true,
        onlyFiles: true,
        ignore: ["node_modules/**", "dist/**", ".astro/**", ".mastra/**", ".workflow/**"],
      });

  const violations: CodeQualityViolation[] = [];
  const warnings: CodeQualityViolation[] = [];
  const scanned: string[] = [];
  const excluded: string[] = [];

  for (const file of files) {
    const extension = file.slice(file.lastIndexOf("."));
    if (!SOURCE_EXTENSIONS.has(extension)) continue;

    const content = await readFile(file, "utf8");
    const relativePath = relativeFile(root, file);

    if (COPY_FILE_PATTERN.test(relativePath)) {
      excluded.push(relativePath);
      continue;
    }

    const locator = createLocator(content);
    scanned.push(relativePath);

    if (
      extension === ".css" &&
      relativePath.startsWith("src/") &&
      relativePath !== PRODUCT_STYLE_FILE
    ) {
      const offset = 0;
      const position = locator(offset);
      violations.push({
        file: relativePath,
        rule: "no-extra-css",
        line: position.line,
        column: position.column,
        message:
          "src/styles/global.css is the only product CSS file. Move styles to it or use Tailwind utilities.",
        snippet: lineSnippet(content, offset),
      });
    }

    const push = (rule: string, offset: number, message: string): void => {
      const position = locator(offset);
      violations.push({
        file: relativePath,
        rule,
        line: position.line,
        column: position.column,
        message,
        snippet: lineSnippet(content, offset),
      });
    };

    const warn = (rule: string, offset: number, message: string): void => {
      const position = locator(offset);
      warnings.push({
        file: relativePath,
        rule,
        line: position.line,
        column: position.column,
        message,
        snippet: lineSnippet(content, offset),
      });
    };

    if (extension === ".astro") {
      scanAstro(content, file, push);
      scanPx(content, push);
      scanClassValues(content, file, extension, push, warn, theme);
      scanTags(content, push);
      continue;
    }

    if (extension === ".css") {
      for (const comment of collectCssComments(content, 0)) {
        push(
          "no-comment",
          comment.start,
          "Remove comments from product code; keep global.css declarative.",
        );
      }
      scanPx(content, push);
      continue;
    }

    if (extension === ".html") {
      for (const comment of collectHtmlComments(content, 0)) {
        push("no-comment", comment.start, "Remove comments from product code.");
      }
      scanTags(content, push);
      scanPx(content, push);
      scanClassValues(content, file, extension, push, warn, theme);
      continue;
    }

    if (TS_EXTENSIONS.has(extension)) {
      scanScriptFile(content, file, push);
      scanPx(content, push);
      scanClassValues(content, file, extension, push, warn, theme);
    }
  }

  violations.push(...(await scanComponentStructure(root)));
  violations.push(...(await scanSectionImports(root)));

  const order = (left: CodeQualityViolation, right: CodeQualityViolation): number =>
    left.file.localeCompare(right.file) ||
    left.line - right.line ||
    left.column - right.column ||
    left.rule.localeCompare(right.rule);

  const uniqueViolations = dedupeViolations(violations);

  return {
    success: uniqueViolations.length === 0,
    violations: uniqueViolations.sort(order),
    warnings: warnings.sort(order),
    scanned: [...new Set(scanned)].sort((left, right) => left.localeCompare(right)),
    excluded: [...new Set(excluded)].sort((left, right) => left.localeCompare(right)),
  };
}

import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import fg from "fast-glob";
import type { FontAsset } from "../../src/engine/schemas";

export type FontInspectionIssue = {
  path: string;
  message: string;
  code: string;
};

export type FontInspectionResult = {
  fonts: FontAsset[];
  errors: FontInspectionIssue[];
  warnings: string[];
};

const FONT_FILE_GLOB = "**/*.{woff,woff2,ttf,otf,eot}";
const STYLE_GLOB = ["**/*.css", "**/*.html"];
const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "helvetica neue",
  "times new roman",
  "georgia",
  "arial",
  "courier",
  "courier new",
  "verdana",
  "tahoma",
  "trebuchet ms",
  "impact",
]);

type FontDeclaration = {
  family: string;
  files: string[];
  weights: string[];
  styles: string[];
  unicodeRanges: string[];
  display?: string;
  remote: boolean;
  remoteUrl?: string;
};

function toPosix(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//, "");
}

function unquote(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function firstFamily(value: string): string[] {
  return value
    .split(",")
    .map((entry) => unquote(entry))
    .filter((entry) => entry.length > 0 && !GENERIC_FAMILIES.has(entry.toLowerCase()));
}

function isRemote(value: string): boolean {
  return /^(?:https?:)?\/\//i.test(value) || value.startsWith("data:");
}

function declarationBlock(body: string): Map<string, string> {
  const properties = new Map<string, string>();

  for (const match of body.matchAll(/([a-z-]+)\s*:\s*([^;]+)(?:;|$)/gi)) {
    properties.set(match[1]!.toLowerCase(), match[2]!.trim());
  }

  return properties;
}

function srcFiles(src: string): { files: string[]; remote: boolean; remoteUrls: string[] } {
  const files: string[] = [];
  const remoteUrls: string[] = [];
  let remote = false;

  for (const match of src.matchAll(/url\(\s*(?:["']?)([^"')]+)(?:["']?)\s*\)/gi)) {
    const value = match[1]!.trim();
    if (!value) continue;
    if (isRemote(value)) {
      remote = true;
      remoteUrls.push(value);
      continue;
    }
    files.push(toPosix(value));
  }

  return { files, remote, remoteUrls };
}

function mergeDeclaration(
  declarations: Map<string, FontDeclaration>,
  declaration: FontDeclaration,
): void {
  const existing = declarations.get(declaration.family);
  if (!existing) {
    declarations.set(declaration.family, declaration);
    return;
  }

  existing.files = [...new Set([...existing.files, ...declaration.files])];
  existing.weights = [...new Set([...existing.weights, ...declaration.weights])];
  existing.styles = [...new Set([...existing.styles, ...declaration.styles])];
  existing.unicodeRanges = [
    ...new Set([...existing.unicodeRanges, ...declaration.unicodeRanges]),
  ];
  existing.remote ||= declaration.remote;
  existing.display ??= declaration.display;
  existing.remoteUrl ??= declaration.remoteUrl;
}

function remoteFontDeclarations(source: string): FontDeclaration[] {
  const declarations: FontDeclaration[] = [];

  for (const match of source.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'\s>]+/gi)) {
    const url = match[0].startsWith("http") ? match[0] : `https://${match[0]}`;
    for (const familyMatch of url.matchAll(/family=([^&]+)/gi)) {
      const value = decodeURIComponent(familyMatch[1]!.replaceAll("+", " "));
      const [family, weights] = value.split(":");
      if (!family) continue;
      const weightValue = weights?.match(/wght@([^&]+)/)?.[1];
      declarations.push({
        family: family.trim(),
        files: [],
        weights: weightValue ? weightValue.split(";").filter(Boolean) : [],
        styles: [],
        unicodeRanges: [],
        remote: true,
        remoteUrl: url,
      });
    }
  }

  return declarations;
}

function collectFontDeclarations(
  root: string,
  files: readonly string[],
  errors: FontInspectionIssue[],
): Map<string, FontDeclaration> {
  const declarations = new Map<string, FontDeclaration>();

  for (const file of files) {
    const source = readFileSync(join(root, file), "utf8");
    for (const match of source.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
      const properties = declarationBlock(match[1] ?? "");
      const family = unquote(properties.get("font-family") ?? "");
      if (!family) {
        errors.push({
          path: file,
          message: "@font-face is missing font-family.",
          code: "font_face_family_missing",
        });
        continue;
      }

      const src = properties.get("src");
      if (!src) {
        errors.push({
          path: file,
          message: `@font-face for "${family}" is missing src.`,
          code: "font_face_src_missing",
        });
        continue;
      }

      const resolved = srcFiles(src);

      mergeDeclaration(declarations, {
        family,
        files: resolved.files,
        weights: properties.get("font-weight") ? [properties.get("font-weight")!] : [],
        styles: properties.get("font-style") ? [properties.get("font-style")!] : [],
        unicodeRanges: properties.get("unicode-range") ? [properties.get("unicode-range")!] : [],
        display: properties.get("font-display"),
        remote: resolved.remote,
        ...(resolved.remoteUrls[0] ? { remoteUrl: resolved.remoteUrls[0] } : {}),
      });
    }

    for (const match of source.matchAll(/--font-[\w-]+\s*:\s*([^;]+);/gi)) {
      for (const family of firstFamily(match[1] ?? "")) {
        mergeDeclaration(declarations, {
          family,
          files: [],
          weights: [],
          styles: [],
          unicodeRanges: [],
          remote: false,
        });
      }
    }

    for (const declaration of remoteFontDeclarations(source)) {
      mergeDeclaration(declarations, declaration);
    }
  }

  for (const [family, declaration] of declarations) {
    for (const fontFile of declaration.files) {
      if (existsSync(join(root, fontFile))) continue;
      errors.push({
        path: fontFile,
        message: `Font file for "${family}" was referenced by @font-face but does not exist.`,
        code: "font_file_missing",
      });
    }
  }

  return new Map(
    [...declarations].map(([family, declaration]) => {
      const missing = declaration.files.some((fontFile) => !existsSync(join(root, fontFile)));
      return [family, { ...declaration, files: missing ? [] : declaration.files }];
    }),
  );
}

function strayFontFiles(
  binaries: readonly string[],
  declarations: Map<string, FontDeclaration>,
): FontInspectionIssue[] {
  const declared = new Set(
    [...declarations.values()].flatMap((declaration) => declaration.files.map(toPosix)),
  );

  return binaries
    .filter((file) => !declared.has(toPosix(file)))
    .map((file) => ({
      path: toPosix(file),
      message:
        "Font binary is present but no @font-face rule declares it; add the @font-face source or remove the file.",
      code: "font_face_missing",
    }));
}

function toFontAsset(declaration: FontDeclaration): FontAsset {
  const source = declaration.files.length > 0 ? "local" : declaration.remote ? "remote" : "system";

  return {
    family: declaration.family,
    source,
    files: [...new Set(declaration.files.map(toPosix))].sort((first, second) =>
      first.localeCompare(second),
    ),
    weights: [...new Set(declaration.weights)],
    styles: [...new Set(declaration.styles)],
    unicodeRanges: [...new Set(declaration.unicodeRanges)],
    ...(declaration.display ? { display: declaration.display } : {}),
    ...(declaration.remoteUrl ? { url: declaration.remoteUrl } : {}),
  };
}

export function inspectPrototypeFonts(root: string): FontInspectionResult {
  const errors: FontInspectionIssue[] = [];
  const warnings: string[] = [];
  const resolvedRoot = resolve(root);

  if (!existsSync(resolvedRoot) || !statSync(resolvedRoot).isDirectory()) {
    return {
      fonts: [],
      errors: [
        {
          path: root,
          message: "Prototype root was not found while inspecting fonts.",
          code: "prototype_root_missing",
        },
      ],
      warnings,
    };
  }

  const styleFiles = fg
    .sync(STYLE_GLOB, {
      cwd: resolvedRoot,
      onlyFiles: true,
      dot: true,
      ignore: ["**/node_modules/**", "screenshots/**"],
    })
    .sort((first, second) => first.localeCompare(second));
  const binaries = fg
    .sync(FONT_FILE_GLOB, {
      cwd: resolvedRoot,
      onlyFiles: true,
      dot: true,
      ignore: ["**/node_modules/**", "screenshots/**"],
    })
    .sort((first, second) => first.localeCompare(second));

  const declarations = collectFontDeclarations(resolvedRoot, styleFiles, errors);
  errors.push(...strayFontFiles(binaries, declarations));

  if ([...declarations.values()].some((declaration) => declaration.remote)) {
    warnings.push(
      "The prototype declares remote fonts; keep the remote family stack unless local binaries are provided.",
    );
  }

  return {
    fonts: [...declarations.values()]
      .map(toFontAsset)
      .sort((first, second) => first.family.localeCompare(second.family)),
    errors,
    warnings,
  };
}

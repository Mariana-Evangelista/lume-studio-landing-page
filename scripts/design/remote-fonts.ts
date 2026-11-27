import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { FontAsset } from "../../src/engine/schemas";

export type FontFetchResponse = {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
};

export type FontFetch = (url: string) => Promise<FontFetchResponse>;

export type RemoteFontError = {
  path: string;
  message: string;
  code: string;
};

export type LocalizeRemoteFontsResult = {
  fonts: FontAsset[];
  files: string[];
  errors: RemoteFontError[];
};

export type LocalizeRemoteFontsOptions = {
  root: string;
  fonts: readonly FontAsset[];
  fetchImpl?: FontFetch;
};

const defaultFetch: FontFetch = (url) =>
  fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
    },
  });

function familySlug(family: string): string {
  return (
    family
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "font"
  );
}

function descriptorSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "default";
}

function properties(body: string): Map<string, string> {
  const result = new Map<string, string>();

  for (const match of body.matchAll(/([a-z-]+)\s*:\s*([^;]+)(?:;|$)/gi)) {
    result.set(match[1]!.toLowerCase(), match[2]!.trim());
  }

  return result;
}

type GoogleFontFace = {
  family: string;
  source: string;
  weight: string;
  style: string;
  display?: string;
  unicodeRange?: string;
};

function googleFontFaces(css: string): GoogleFontFace[] {
  const faces: GoogleFontFace[] = [];

  for (const match of css.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    const values = properties(match[1] ?? "");
    const family = (values.get("font-family") ?? "").replace(/^["']|["']$/g, "").trim();
    const src = values.get("src") ?? "";
    const sources = [...src.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)]
      .map((entry) => entry[1]!.trim())
      .filter((entry) => /\.(woff2?|ttf|otf)(?:[?#]|$)/i.test(entry));
    const source = sources.find((entry) => /\.woff2?(?:[?#]|$)/i.test(entry)) ?? sources[0];
    if (!family || !source) continue;

    faces.push({
      family,
      source,
      weight: values.get("font-weight") ?? "400",
      style: values.get("font-style") ?? "normal",
      display: values.get("font-display"),
      unicodeRange: values.get("unicode-range"),
    });
  }

  return faces;
}

function fontExtension(url: string): "woff2" | "woff" | "ttf" | "otf" {
  if (/\.woff2(?:[?#]|$)/i.test(url)) return "woff2";
  if (/\.woff(?:[?#]|$)/i.test(url)) return "woff";
  if (/\.otf(?:[?#]|$)/i.test(url)) return "otf";
  return "ttf";
}

function isDirectFontUrl(url: string): boolean {
  return /\.(woff2?|ttf|otf)(?:[?#]|$)/i.test(url);
}

function verifyFontBuffer(buffer: Buffer, extension: string): boolean {
  if (buffer.length < 12) return false;
  const magic = buffer.subarray(0, 4).toString("ascii");

  if (extension === "woff2") return magic === "wOF2";
  if (extension === "woff") return magic === "wOFF";
  if (extension === "otf") return magic === "OTTO";
  return buffer[0] === 0x00 && buffer[1] === 0x01 && buffer[2] === 0x00 && buffer[3] === 0x00;
}

async function writeLocalizedFont(
  root: string,
  relativePath: string,
  buffer: Buffer,
): Promise<void> {
  const path = join(root, relativePath);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buffer);
}

/**
 * Resolves remote Google Fonts CSS into local font binaries. Every family is
 * written to both `public/fonts/<family>/` and `.workflow/fonts-cache/<family>/`
 * so a worktree can install it without network access.
 */
export async function localizeRemoteFonts(
  options: LocalizeRemoteFontsOptions,
): Promise<LocalizeRemoteFontsResult> {
  const fetchImpl = options.fetchImpl ?? defaultFetch;
  const files: string[] = [];
  const errors: RemoteFontError[] = [];
  const localizedByFamily = new Map<string, FontAsset>();

  for (const font of options.fonts) {
    if (font.source !== "remote") continue;

    if (!font.url) {
      errors.push({
        path: `designReference.fonts.${font.family}`,
        message: `Remote font "${font.family}" has no Google Fonts URL to resolve.`,
        code: "font_remote_url_missing",
      });
      continue;
    }

    const existing = localizedByFamily.get(font.family.toLowerCase());
    if (existing) continue;

    const localized = await localizeFamily({ font, fetchImpl, root: options.root, errors, files });
    if (localized) {
      localizedByFamily.set(font.family.toLowerCase(), localized);
    }
  }

  const localizedFonts = options.fonts.flatMap((font) => {
    if (font.source !== "remote") return [font];
    const localized = localizedByFamily.get(font.family.toLowerCase());
    return localized ? [localized] : [];
  });

  return { fonts: localizedFonts, files, errors };
}

async function localizeDirectFont(
  input: {
    font: FontAsset;
    fetchImpl: FontFetch;
    root: string;
    errors: RemoteFontError[];
    files: string[];
  },
  url: string,
): Promise<FontAsset | undefined> {
  const { font, fetchImpl, root, errors, files } = input;
  const extension = fontExtension(url);
  let buffer: Buffer;

  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    buffer = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    errors.push({
      path: `designReference.fonts.${font.family}.files`,
      message: `Could not download "${url}" for "${font.family}": ${(error as Error).message}`,
      code: "font_download_failed",
    });
    return undefined;
  }

  if (!verifyFontBuffer(buffer, extension)) {
    errors.push({
      path: `designReference.fonts.${font.family}.files`,
      message: `Downloaded file for "${font.family}" is not a valid ${extension} font.`,
      code: "font_download_failed",
    });
    return undefined;
  }

  const slug = familySlug(font.family);
  const weight = font.weights[0] ?? "400";
  const style = font.styles[0] ?? "normal";
  const fileName = `${descriptorSlug(weight)}-${descriptorSlug(style)}-0.${extension}`;
  const publicPath = `public/fonts/${slug}/${fileName}`;
  const cachePath = `.workflow/fonts-cache/${slug}/${fileName}`;

  try {
    await writeLocalizedFont(root, publicPath, buffer);
    await writeLocalizedFont(root, cachePath, buffer);
  } catch (error) {
    errors.push({
      path: publicPath,
      message: `Could not write local font "${publicPath}": ${(error as Error).message}`,
      code: "font_write_failed",
    });
    return undefined;
  }

  files.push(publicPath);

  return {
    family: font.family,
    source: "local",
    files: [publicPath],
    weights: [weight],
    styles: [style],
    unicodeRanges: [font.unicodeRanges[0] ?? ""],
    ...(font.display ? { display: font.display } : {}),
  };
}

async function localizeFamily(input: {
  font: FontAsset;
  fetchImpl: FontFetch;
  root: string;
  errors: RemoteFontError[];
  files: string[];
}): Promise<FontAsset | undefined> {
  const { font, fetchImpl, root, errors, files } = input;
  const cssUrl = font.url!;

  if (isDirectFontUrl(cssUrl)) {
    return localizeDirectFont(input, cssUrl);
  }

  let css: string;

  try {
    const response = await fetchImpl(cssUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    css = await response.text();
  } catch (error) {
    errors.push({
      path: `designReference.fonts.${font.family}.url`,
      message: `Could not fetch Google Fonts CSS for "${font.family}": ${(error as Error).message}`,
      code: "font_download_failed",
    });
    return undefined;
  }

  const faces = googleFontFaces(css).filter(
    (face) => face.family.toLowerCase() === font.family.toLowerCase(),
  );
  if (faces.length === 0) {
    errors.push({
      path: `designReference.fonts.${font.family}.url`,
      message: `Google Fonts CSS did not declare "${font.family}".`,
      code: "font_download_failed",
    });
    return undefined;
  }

  const slug = familySlug(font.family);
  const localizedFiles: string[] = [];
  const weights: string[] = [];
  const styles: string[] = [];
  const unicodeRanges: string[] = [];
  let display: string | undefined;

  for (const [index, face] of faces.entries()) {
    const sourceUrl = new URL(face.source, cssUrl).toString();
    const extension = fontExtension(sourceUrl);
    let buffer: Buffer;

    try {
      const response = await fetchImpl(sourceUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      buffer = Buffer.from(await response.arrayBuffer());
    } catch (error) {
      errors.push({
        path: `designReference.fonts.${font.family}.files`,
        message: `Could not download "${face.source}" for "${font.family}": ${(error as Error).message}`,
        code: "font_download_failed",
      });
      return undefined;
    }

    if (!verifyFontBuffer(buffer, extension)) {
      errors.push({
        path: `designReference.fonts.${font.family}.files`,
        message: `Downloaded file for "${font.family}" is not a valid ${extension} font.`,
        code: "font_download_failed",
      });
      return undefined;
    }

    const fileName = `${descriptorSlug(face.weight)}-${descriptorSlug(face.style)}-${index}.${extension}`;
    const publicPath = `public/fonts/${slug}/${fileName}`;
    const cachePath = `.workflow/fonts-cache/${slug}/${fileName}`;

    try {
      await writeLocalizedFont(root, publicPath, buffer);
      await writeLocalizedFont(root, cachePath, buffer);
    } catch (error) {
      errors.push({
        path: publicPath,
        message: `Could not write local font "${publicPath}": ${(error as Error).message}`,
        code: "font_write_failed",
      });
      return undefined;
    }

    localizedFiles.push(publicPath);
    files.push(publicPath);
    weights.push(face.weight);
    styles.push(face.style);
    unicodeRanges.push(face.unicodeRange ?? "");
    display ??= face.display;
  }

  return {
    family: font.family,
    source: "local",
    files: localizedFiles,
    weights,
    styles,
    unicodeRanges,
    ...(display ? { display } : {}),
  };
}

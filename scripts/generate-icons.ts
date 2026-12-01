import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const FAVICON_PATH = resolve("public/favicon.svg");
const OUTPUT_DIR = resolve("public");
const ICON_SIZES = [180, 192, 512] as const;
const ICON_INSET = 0.72;

type ViewBox = { x: number; y: number; width: number; height: number };

export type IconSource = {
  path: string;
  svg: Buffer;
  background?: string;
};

function numberAttribute(tag: string, name: string): number | undefined {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  if (!match?.[1]) return undefined;

  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

function fillAttribute(tag: string): string | undefined {
  const value = tag.match(/\bfill\s*=\s*["']([^"']+)["']/i)?.[1]?.trim();
  if (!value || /^(none|transparent|url\()/i.test(value)) return undefined;
  return value;
}

function readViewBox(svg: string): ViewBox | undefined {
  const match = svg.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  if (match?.[1]) {
    const values = match[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (
      values.length === 4 &&
      values.every(Number.isFinite) &&
      (values[2] ?? 0) > 0 &&
      (values[3] ?? 0) > 0
    ) {
      return {
        x: values[0] ?? 0,
        y: values[1] ?? 0,
        width: values[2] ?? 0,
        height: values[3] ?? 0,
      };
    }
  }

  const root = svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const width = numberAttribute(root, "width");
  const height = numberAttribute(root, "height");
  return width && height ? { x: 0, y: 0, width, height } : undefined;
}

/**
 * Returns the favicon's own full-bleed background, if it declares one. The
 * generator never invents a canvas color; it only reuses a shape that already
 * covers the favicon canvas.
 */
export function svgBackgroundColor(svg: string): string | undefined {
  const viewBox = readViewBox(svg);
  if (!viewBox) return undefined;

  const toleranceX = viewBox.width * 0.02;
  const toleranceY = viewBox.height * 0.02;

  for (const match of svg.matchAll(/<circle\b[^>]*>/gi)) {
    const tag = match[0];
    const cx = numberAttribute(tag, "cx");
    const cy = numberAttribute(tag, "cy");
    const radius = numberAttribute(tag, "r");
    if (cx === undefined || cy === undefined || radius === undefined) continue;

    const coversCanvas = radius * 2 >= Math.min(viewBox.width, viewBox.height) * 0.98;
    const centered =
      Math.abs(cx - (viewBox.x + viewBox.width / 2)) <= toleranceX &&
      Math.abs(cy - (viewBox.y + viewBox.height / 2)) <= toleranceY;
    if (coversCanvas && centered) return fillAttribute(tag);
  }

  for (const match of svg.matchAll(/<rect\b[^>]*>/gi)) {
    const tag = match[0];
    const x = numberAttribute(tag, "x") ?? viewBox.x;
    const y = numberAttribute(tag, "y") ?? viewBox.y;
    const width = numberAttribute(tag, "width");
    const height = numberAttribute(tag, "height");
    if (width === undefined || height === undefined) continue;

    const coversCanvas =
      x <= viewBox.x + toleranceX &&
      y <= viewBox.y + toleranceY &&
      x + width >= viewBox.x + viewBox.width - toleranceX &&
      y + height >= viewBox.y + viewBox.height - toleranceY;
    if (coversCanvas) return fillAttribute(tag);
  }

  return undefined;
}

export async function resolveIconSource(path = FAVICON_PATH): Promise<IconSource> {
  const svg = await readFile(path).catch(() => {
    throw new Error(
      "public/favicon.svg is required to generate app icons. Add it manually and run npm run generate:icons again.",
    );
  });
  const text = svg.toString("utf8");

  return { path, svg, background: svgBackgroundColor(text) };
}

export async function generateIcons(
  options: { sourcePath?: string; outputDir?: string } = {},
): Promise<IconSource> {
  const source = await resolveIconSource(options.sourcePath ?? FAVICON_PATH);
  const outputDir = options.outputDir ?? OUTPUT_DIR;
  const background = source.background ?? { r: 0, g: 0, b: 0, alpha: 0 };

  for (const size of ICON_SIZES) {
    const innerSize = Math.round(size * ICON_INSET);
    const inner = await sharp(source.svg, { density: 600 })
      .resize(innerSize, innerSize, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();

    const filename = size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`;

    await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background,
      },
    })
      .composite([{ input: inner, gravity: "center" }])
      .png()
      .toFile(resolve(outputDir, filename));
  }

  return source;
}

async function main(): Promise<void> {
  const source = await generateIcons();
  console.warn(`✅ Icons generated in public/ from ${source.path}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

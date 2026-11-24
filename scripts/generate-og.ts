import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { site } from "../src/config/site";

const FAVICON_PATH = resolve("public/favicon.svg");
const OUTPUT_PATH = resolve("public/og.png");
const WIDTH = 1200;
const HEIGHT = 630;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function wrapText(value: string, maxLength: number): string[] {
  const lines: string[] = [];
  let current = "";

  for (const word of value.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxLength && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) lines.push(current);
  return lines;
}

function textLines(
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
  attributes: string,
): string {
  return lines
    .map(
      (line, index) =>
        `<text x="${x}" y="${y + index * lineHeight}" ${attributes}>${escapeXml(line)}</text>`,
    )
    .join("\n");
}

const title = site.title || site.name;
const titleLines = wrapText(title, 22);
const titleFontSize = titleLines.length > 1 ? 58 : 76;
const titleLineHeight = titleFontSize + 10;
const descriptionLines = wrapText(site.description, 54);
const domain = new URL(site.url).hostname;
const descriptionY = 250 + titleLines.length * titleLineHeight + 18;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${site.themeColor}" />
  <rect x="80" y="470" width="140" height="6" fill="#ffffff" opacity="0.9" />
  ${textLines(titleLines, 80, 250, titleLineHeight, `font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="${titleFontSize}" font-weight="700" fill="#ffffff"`)}
  ${textLines(descriptionLines, 80, descriptionY, 44, 'font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="30" fill="#ffffff" opacity="0.92"')}
  <text x="80" y="560" font-family="Consolas, Menlo, monospace" font-size="24" fill="#ffffff" opacity="0.85">${escapeXml(domain)}</text>
</svg>`;

function normalizeFavicon(svgContent: string): Buffer {
  const recolored = svgContent
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<svg\b([^>]*)>/i, (_match, attributes: string) => {
      const withoutFill = attributes.replace(/\sfill\s*=\s*"[^"]*"/i, "");
      return `<svg${withoutFill} fill="#ffffff">`;
    });

  return Buffer.from(recolored, "utf8");
}

async function main(): Promise<void> {
  const icon = await sharp(normalizeFavicon(await readFile(FAVICON_PATH, "utf8")), {
    density: 600,
  })
    .resize(84, 84, { fit: "contain" })
    .png()
    .toBuffer();

  await sharp(Buffer.from(svg, "utf8"))
    .composite([{ input: icon, left: 80, top: 64 }])
    .png()
    .toFile(OUTPUT_PATH);

  console.warn(`✅ Open Graph image generated at: ${OUTPUT_PATH}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

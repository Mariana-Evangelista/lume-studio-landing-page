import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { site } from "../src/config/site";

const LOGO_PATH = resolve("src/assets/shared/logo.svg");
const FAVICON_PATH = resolve("public/favicon.svg");
const OUTPUT_DIR = resolve("public");
const ICON_SIZES = [180, 192, 512] as const;

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

/**
 * Prefers the original shared logo when present. Otherwise it uses the shipped
 * favicon and recolors its path so it stays legible on the brand background.
 */
export async function resolveIconSource(): Promise<{ path: string; svg: Buffer }> {
  if (await exists(LOGO_PATH)) {
    return { path: LOGO_PATH, svg: await readFile(LOGO_PATH) };
  }

  const favicon = await readFile(FAVICON_PATH, "utf8");
  const recolored = favicon
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<svg\b([^>]*)>/i, (_match, attributes: string) => {
      const withoutFill = attributes.replace(/\sfill\s*=\s*"[^"]*"/i, "");
      return `<svg${withoutFill} fill="#ffffff">`;
    });

  return { path: FAVICON_PATH, svg: Buffer.from(recolored, "utf8") };
}

async function main(): Promise<void> {
  const source = await resolveIconSource();
  const backgroundColor = site.themeColor;

  for (const size of ICON_SIZES) {
    const innerSize = Math.round(size * 0.72);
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
        background: backgroundColor,
      },
    })
      .composite([{ input: inner, gravity: "center" }])
      .png()
      .toFile(resolve(OUTPUT_DIR, filename));
  }

  console.warn(`✅ Icons generated in public/ from ${source.path}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

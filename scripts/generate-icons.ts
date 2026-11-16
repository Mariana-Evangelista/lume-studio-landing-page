import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const LOGO_PATH = resolve("src/assets/shared/logo.svg");
const OUTPUT_DIR = resolve("public");
const BACKGROUND = "#011526";
const ICON_SIZES = [180, 192, 512] as const;

const logo = await readFile(LOGO_PATH);

for (const size of ICON_SIZES) {
  const innerSize = Math.round(size * 0.72);
  const inner = await sharp(logo, { density: 600 })
    .resize(innerSize, innerSize, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .toBuffer();

  const filename = size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`;

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: BACKGROUND,
    },
  })
    .composite([{ input: inner, gravity: "center" }])
    .png()
    .toFile(resolve(OUTPUT_DIR, filename));
}

console.warn("✅ Icons generated in public/.");
import { access, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { GET } from "../src/pages/site.webmanifest";
import { svgBackgroundColor } from "./generate-icons";

type BrandIcon = {
  file: string;
  width: number;
  height: number;
};

const PROVIDED_ASSETS = ["favicon.ico", "favicon.svg", "og.png"] as const;
const COMPOSED_ICONS: BrandIcon[] = [
  { file: "apple-touch-icon.png", width: 180, height: 180 },
  { file: "icon-192.png", width: 192, height: 192 },
  { file: "icon-512.png", width: 512, height: 512 },
];
const MANIFEST_ICONS = [
  "/favicon.svg",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
] as const;

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

type Rgba = [number, number, number, number];

async function cornerPixel(path: string): Promise<Rgba> {
  const { data } = await sharp(path)
    .ensureAlpha()
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, data[3] ?? 0];
}

async function colorPixel(color: string): Promise<Rgba> {
  const data = await sharp({
    create: { width: 1, height: 1, channels: 4, background: color },
  })
    .raw()
    .toBuffer();

  return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, data[3] ?? 0];
}

async function checkIconIdentity(
  path: string,
  icon: BrandIcon,
  favicon: string,
): Promise<string[]> {
  if (!(await exists(path))) return [];

  const expected = svgBackgroundColor(favicon);
  const [red, green, blue, alpha] = await cornerPixel(path);

  if (!expected) {
    return alpha <= 1
      ? []
      : [
          `public/${icon.file} adds a background that public/favicon.svg does not declare. Regenerate with npm run generate:icons.`,
        ];
  }

  const [expectedRed, expectedGreen, expectedBlue, expectedAlpha] = await colorPixel(expected);
  const matches =
    Math.abs(red - expectedRed) <= 2 &&
    Math.abs(green - expectedGreen) <= 2 &&
    Math.abs(blue - expectedBlue) <= 2 &&
    Math.abs(alpha - expectedAlpha) <= 2;

  return matches
    ? []
    : [
        `public/${icon.file} does not reuse the favicon background ${expected}. Regenerate with npm run generate:icons.`,
      ];
}

async function checkPng(path: string, icon: BrandIcon): Promise<string[]> {
  if (!(await exists(path))) {
    return [`Missing public/${icon.file}. Run npm run generate:icons.`];
  }

  const metadata = await sharp(path).metadata();
  if (metadata.format !== "png") {
    return [`public/${icon.file} must be a PNG file.`];
  }
  if (metadata.width !== icon.width || metadata.height !== icon.height) {
    return [
      `public/${icon.file} must be ${icon.width}x${icon.height}, found ${metadata.width ?? 0}x${metadata.height ?? 0}.`,
    ];
  }
  return [];
}

export async function checkBrandAssets(options: { publicDir?: string } = {}): Promise<string[]> {
  const publicDir = resolve(options.publicDir ?? "public");
  const issues: string[] = [];

  for (const file of PROVIDED_ASSETS) {
    const path = join(publicDir, file);
    if (!(await exists(path))) {
      issues.push(`Missing public/${file}. Add it manually.`);
      continue;
    }
    const fileStat = await stat(path);
    if (fileStat.size === 0) {
      issues.push(`public/${file} is empty. Add the real asset manually.`);
    }
  }

  const faviconPath = join(publicDir, "favicon.svg");
  const favicon = (await exists(faviconPath)) ? await readFile(faviconPath, "utf8") : undefined;

  for (const icon of COMPOSED_ICONS) {
    const iconPath = join(publicDir, icon.file);
    issues.push(...(await checkPng(iconPath, icon)));
    if (favicon) issues.push(...(await checkIconIdentity(iconPath, icon, favicon)));
  }

  const ogPath = join(publicDir, "og.png");
  if (await exists(ogPath)) {
    const metadata = await sharp(ogPath).metadata();
    if (metadata.format !== "png") {
      issues.push("public/og.png must be a PNG file.");
    } else if (metadata.width !== 1200 || metadata.height !== 630) {
      issues.push(
        `public/og.png must be 1200x630, found ${metadata.width ?? 0}x${metadata.height ?? 0}.`,
      );
    }
  }

  const get = GET as unknown as () => Response;
  const manifest = (await get().json()) as { icons?: Array<{ src?: string }> };
  const sources = new Set((manifest.icons ?? []).map((icon) => icon.src));
  for (const source of MANIFEST_ICONS) {
    if (!sources.has(source)) {
      issues.push(`site.webmanifest does not reference ${source}.`);
    }
  }

  return issues;
}

async function main(): Promise<void> {
  const issues = await checkBrandAssets();
  if (issues.length > 0) {
    console.error("❌ Brand assets are incomplete:");
    for (const issue of issues) {
      console.error(`   - ${issue}`);
    }
    process.exitCode = 1;
    return;
  }

  console.warn("✅ Brand assets are complete.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

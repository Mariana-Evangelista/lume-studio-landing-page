import { access, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { GET } from "../src/pages/site.webmanifest";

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

  for (const icon of COMPOSED_ICONS) {
    issues.push(...(await checkPng(join(publicDir, icon.file), icon)));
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

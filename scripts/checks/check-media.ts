import { access, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type MediaResult =
  | { success: true; warnings: string[]; checked: string[] }
  | { success: false; warnings: string[]; errors: string[]; checked: string[] };

type PageSpecLike = {
  integrations?: { sanity?: { media?: { video?: boolean } | null } | null } | null;
};

const SOURCE_EXTENSIONS = new Set([".webp", ".svg", ".mp4"]);
const GENERATED_IMAGE_EXTENSIONS = new Set([".webp"]);
const LEGACY_RASTER = new Set([".jpg", ".jpeg", ".png"]);

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return listFiles(path);
      return entry.isFile() ? [path] : [];
    }),
  );
  return files.flat();
}

function extension(path: string): string {
  const index = path.lastIndexOf(".");
  return index >= 0 ? path.slice(index).toLowerCase() : "";
}

async function readSpec(root: string): Promise<PageSpecLike> {
  try {
    return JSON.parse(await readFile(join(root, "page-spec.json"), "utf8")) as PageSpecLike;
  } catch {
    return {};
  }
}

function inspectGenerated(
  relative: string,
  extensionName: string,
  videoEnabled: boolean,
): string[] {
  if (extensionName === ".svg") {
    return [`${relative}: SVG stays code-only and is never generated from Sanity.`];
  }

  if (extensionName === ".mp4") {
    return videoEnabled
      ? []
      : [`${relative}: generated video requires integrations.sanity.media.video: true.`];
  }

  if (GENERATED_IMAGE_EXTENSIONS.has(extensionName)) return [];

  return [
    `${relative}: generated media must be WebP or MP4; ${extensionName || "no extension"} is not allowed.`,
  ];
}

export async function checkMedia(options: { root?: string } = {}): Promise<MediaResult> {
  const root = resolve(options.root ?? process.cwd());
  const assetsRoot = join(root, "src", "assets");
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked: string[] = [];

  const spec = await readSpec(root);
  const sanityEnabled = Boolean(spec.integrations?.sanity);
  const videoEnabled = spec.integrations?.sanity?.media?.video === true;

  for (const legacyRoot of ["public/media", "public/sanity"]) {
    if (await exists(join(root, legacyRoot))) {
      errors.push(`${legacyRoot}: generated media belongs in src/assets/sanity, not public/.`);
    }
  }

  if (!(await exists(assetsRoot))) {
    if (errors.length > 0) return { success: false, warnings, errors, checked };
    return { success: true, warnings: ["No src/assets directory to validate."], checked };
  }

  const generatedRoot = join(assetsRoot, "sanity");

  if ((await exists(generatedRoot)) && !sanityEnabled) {
    errors.push(
      "src/assets/sanity: generated media exists without integrations.sanity in page-spec.json.",
    );
  }

  for (const path of await listFiles(assetsRoot)) {
    const relative = path.slice(root.length + 1).replaceAll("\\", "/");
    const extensionName = extension(relative);
    checked.push(relative);

    if (relative.startsWith("src/assets/sanity/")) {
      errors.push(...inspectGenerated(relative, extensionName, videoEnabled));
      continue;
    }

    if (LEGACY_RASTER.has(extensionName)) {
      warnings.push(
        `${relative}: legacy raster format; assets:sync converts prototype raster images to WebP.`,
      );
      continue;
    }

    if (!SOURCE_EXTENSIONS.has(extensionName)) {
      warnings.push(`${relative}: unexpected media extension ${extensionName || "none"}.`);
    }
  }

  if (errors.length > 0) return { success: false, warnings, errors, checked };
  return { success: true, warnings, checked };
}

async function main(): Promise<void> {
  const result = await checkMedia();
  for (const warning of result.warnings) console.warn(`⚠️  ${warning}`);
  if (result.success) {
    console.warn(`Media check passed: ${result.checked.length} file(s).`);
    return;
  }

  console.error("Media check failed:");
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

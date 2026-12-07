import { constants } from "node:fs";
import { copyFile, mkdir, readFile, readdir, stat } from "node:fs/promises";
import { dirname, extname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const RASTER_EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);
const MANAGED_RASTER_EXTENSIONS = new Set([...RASTER_EXTENSIONS, ".webp"]);
const WEBP_QUALITY = 82;

type RecordValue = Record<string, unknown>;

export type SyncAssetsOptions = {
  root: string;
  prototypeRoot?: string;
  sectionIds?: readonly string[];
  sanity?: boolean;
  pages?: readonly PageTarget[];
  media?: readonly MediaAssetLike[];
};

export type MediaAssetLike = {
  readonly source: string;
  readonly prototype?: string;
  readonly editable?: boolean;
  readonly sectionId: string;
};

function normalizePrototypePath(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

export type PageTarget = {
  readonly id: string;
  readonly sections: readonly string[];
};

export type SyncAssetsResult = {
  copied: string[];
  skipped: string[];
  warnings: string[];
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sectionId(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  return typeof value.id === "string" && value.id.length > 0 ? value.id : undefined;
}

function collectSectionIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const id = sectionId(entry);
    return id ? [id] : [];
  });
}

export function pageSectionIds(spec: unknown): string[] {
  if (!isRecord(spec) || !isRecord(spec.content)) return [];
  const content = spec.content;
  const ids = [...collectSectionIds(content.sections)];

  if (Array.isArray(content.pages)) {
    for (const page of content.pages) {
      if (!isRecord(page)) continue;
      ids.push(...collectSectionIds(page.sections));
    }
  }

  return [...new Set(ids)];
}

export function pageTargets(spec: unknown): PageTarget[] {
  if (!isRecord(spec) || !isRecord(spec.content)) return [];
  const content = spec.content;
  if (Array.isArray(content.pages) && content.pages.length > 0) {
    return content.pages.flatMap((page) => {
      if (!isRecord(page) || typeof page.id !== "string") return [];
      return [{ id: page.id, sections: collectSectionIds(page.sections) }];
    });
  }
  return [{ id: "index", sections: collectSectionIds(content.sections) }];
}

function pageForSection(pages: readonly PageTarget[], section: string): string {
  if (section === "shared") return "shared";
  return pages.find((page) => page.sections.includes(section))?.id ?? "index";
}

function folderAliases(folder: string): string[] {
  const aliases = new Set([folder]);
  aliases.add(folder.replace(/^about-us-/, "about-"));
  aliases.add(folder.replace(/^about-/, "about-us-"));
  aliases.add(folder.replace(/-us(?=-|$)/g, ""));
  return [...aliases];
}

function targetFolder(folder: string, sectionIds: readonly string[]): string {
  if (folder === "shared") return "shared";
  const match = folderAliases(folder).find((alias) => sectionIds.includes(alias));
  return match ?? "shared";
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

async function copyAsset(source: string, target: string): Promise<boolean> {
  await mkdir(dirname(target), { recursive: true });
  try {
    await copyFile(source, target, constants.COPYFILE_EXCL);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function copyConvertedAsset(
  source: string,
  target: string,
): Promise<{ copied: boolean; target: string }> {
  const extension = extname(source).toLowerCase();

  if (!RASTER_EXTENSIONS.has(extension)) {
    return { copied: await copyAsset(source, target), target };
  }

  const webpTarget = `${target.slice(0, -extension.length)}.webp`;
  if (await pathExists(webpTarget)) return { copied: false, target: webpTarget };

  await mkdir(dirname(webpTarget), { recursive: true });
  await sharp(source).webp({ quality: WEBP_QUALITY }).toFile(webpTarget);
  return { copied: true, target: webpTarget };
}

export async function syncPrototypeAssets(options: SyncAssetsOptions): Promise<SyncAssetsResult> {
  const prototypeRoot = options.prototypeRoot ?? join(options.root, "prototype", "assets");
  const assetsRoot = join(options.root, "src", "assets");
  const sectionIds = options.sectionIds ?? [];
  const pages = options.pages ?? [{ id: "index", sections: sectionIds }];
  const sanity = options.sanity === true;
  const copied: string[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];

  try {
    const info = await stat(prototypeRoot);
    if (!info.isDirectory()) {
      warnings.push(`Prototype assets path is not a directory: ${prototypeRoot}`);
      return { copied, skipped, warnings };
    }
  } catch {
    warnings.push(`No prototype assets found at ${prototypeRoot}.`);
    return { copied, skipped, warnings };
  }

  const entries = await readdir(prototypeRoot, { withFileTypes: true });
  const mediaByPrototype = new Map<string, MediaAssetLike>();
  for (const asset of options.media ?? []) {
    if (asset.prototype) {
      mediaByPrototype.set(
        normalizePrototypePath(asset.prototype),
        asset,
      );
    }
  }

  for (const entry of entries) {
    const sourcePath = join(prototypeRoot, entry.name);
    const files = entry.isDirectory() ? await listFiles(sourcePath) : [sourcePath];
    const target = entry.isDirectory() ? targetFolder(entry.name, sectionIds) : "shared";
    if (
      target === "sanity" ||
      entry.name === "sanity" ||
      entry.name === ".sanity-staging" ||
      entry.name === ".sanity-backup"
    ) {
      warnings.push(`Skipping managed media path ${sourcePath}; it is owned by the promotion.`);
      continue;
    }

    for (const source of files) {
      const extension = extname(source).toLowerCase();
      const sourceRelative = normalizePrototypePath(relative(options.root, source));
      const mapped = mediaByPrototype.get(sourceRelative);
      if (mapped) {
        const targetRelative = mapped.source
          .replaceAll("\\", "/")
          .replace(/^src\/assets\//, "");
        const targetPath = join(assetsRoot, targetRelative);
        const result = await copyConvertedAsset(source, targetPath);
        const displayPath = relative(options.root, result.target).replace(/\\/g, "/");
        if (result.copied) copied.push(displayPath);
        else skipped.push(displayPath);
        continue;
      }

      const managed = sanity && MANAGED_RASTER_EXTENSIONS.has(extension);
      const fileRelative = entry.isDirectory()
        ? relative(sourcePath, source)
        : entry.name;
      const managedBase =
        target === "shared"
          ? join("sanity", "defaults", "shared")
          : join("sanity", "defaults", pageForSection(pages, target), target);
      const targetRelative = managed
        ? join(managedBase, fileRelative)
        : entry.isDirectory()
          ? join(target, fileRelative)
          : join(target, entry.name);
      const targetPath = join(assetsRoot, targetRelative);
      const result = await copyConvertedAsset(source, targetPath);
      const displayPath = relative(options.root, result.target).replace(/\\/g, "/");
      if (result.copied) copied.push(displayPath);
      else skipped.push(displayPath);
    }
  }

  return { copied, skipped, warnings };
}

type CliOptions = {
  root: string;
  prototypeRoot?: string;
  specPath: string;
};

function readFlag(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function usage(): string {
  return [
    "Usage: npm run assets:sync [-- --root <dir> --prototype <dir> --spec <file>]",
    "",
    "Copies prototype media into src/assets/<section>/ or src/assets/shared/.",
    "Raster images are converted to WebP; SVG and video files are copied as-is.",
    "Existing files are never overwritten.",
  ].join("\n");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.warn(usage());
    return;
  }

  const root = readFlag(args, "--root") ?? process.cwd();
  const options: CliOptions = {
    root,
    prototypeRoot: readFlag(args, "--prototype"),
    specPath: readFlag(args, "--spec") ?? join(root, "page-spec.json"),
  };

  let sectionIds: string[] = [];
  let pages: PageTarget[] = [];
  let sanity = false;
  let media: MediaAssetLike[] = [];
  try {
    const spec = JSON.parse(await readFile(options.specPath, "utf8")) as unknown;
    sectionIds = pageSectionIds(spec);
    pages = pageTargets(spec);
    sanity = isRecord(spec) && isRecord(spec.integrations) && isRecord(spec.integrations.sanity);
    media = isRecord(spec) && Array.isArray(spec.media) ? (spec.media as MediaAssetLike[]) : [];
  } catch {
    console.warn(`⚠️  Could not read ${options.specPath}; folders will map to src/assets/shared.`);
  }

  const result = await syncPrototypeAssets({
    root: options.root,
    prototypeRoot: options.prototypeRoot,
    sectionIds,
    pages,
    sanity,
    media,
  });

  for (const warning of result.warnings) console.warn(`⚠️  ${warning}`);
  if (result.copied.length === 0 && result.skipped.length === 0) {
    console.warn("No prototype assets to sync.");
    return;
  }

  console.warn(
    `✅ Synced ${result.copied.length} asset(s); ${result.skipped.length} already present.`,
  );
}

const isCli = process.argv[1] ? pathToFileURL(process.argv[1]).href === import.meta.url : false;

if (isCli) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

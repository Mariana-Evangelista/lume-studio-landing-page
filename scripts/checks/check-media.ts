import { access, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type MediaResult =
  | { success: true; warnings: string[]; checked: string[] }
  | { success: false; warnings: string[]; errors: string[]; checked: string[] };

type PageSpecLike = {
  integrations?: { sanity?: { media?: { video?: boolean } | null } | null } | null;
  media?: Array<{ source?: unknown; editable?: unknown }> | null;
};

type ManifestEntry = {
  file?: unknown;
  alt?: unknown;
  kind?: unknown;
};

type Manifest = {
  version?: unknown;
  slots?: Record<string, ManifestEntry>;
};

type RegistrySlot = {
  id?: unknown;
  decorative?: unknown;
  kind?: unknown;
  sourcePath?: unknown;
};

const SOURCE_EXTENSIONS = new Set([".webp", ".svg", ".mp4"]);
const MANAGED_IMAGE_EXTENSIONS = new Set([".webp"]);
const RASTER_EXTENSIONS = new Set([".webp", ".jpg", ".jpeg", ".png"]);
const LEGACY_RASTER = new Set([".jpg", ".jpeg", ".png"]);
const ALT_MAX_LENGTH = 160;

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

async function listDirectories(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const directories = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory()) return [];
      const path = join(directory, entry.name);
      return [path, ...(await listDirectories(path))];
    }),
  );
  return directories.flat();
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

async function readManifest(root: string): Promise<Manifest | undefined> {
  try {
    return JSON.parse(
      await readFile(join(root, "src", "images", "sanity-manifest.json"), "utf8"),
    ) as Manifest;
  } catch {
    return undefined;
  }
}

async function readRegistry(root: string): Promise<Map<string, RegistrySlot> | undefined> {
  const path = join(root, "src", "images", "registry.ts");
  if (!(await exists(path))) return undefined;

  try {
    const module = (await import(pathToFileURL(path).href)) as {
      mediaRegistry?: RegistrySlot[];
    };
    if (!Array.isArray(module.mediaRegistry)) return undefined;
    const registry = new Map<string, RegistrySlot>();
    for (const slot of module.mediaRegistry) {
      if (typeof slot.id === "string") registry.set(slot.id, slot);
    }
    return registry;
  } catch {
    return undefined;
  }
}

function validateAlt(
  key: string,
  entry: ManifestEntry,
  slot: RegistrySlot | undefined,
  errors: string[],
): void {
  const alt = typeof entry.alt === "string" ? entry.alt : undefined;
  if (entry.alt !== undefined && typeof entry.alt !== "string") {
    errors.push(`src/assets/sanity: manifest slot "${key}" has a non-string alt.`);
    return;
  }

  if (slot?.decorative === true) {
    if (alt !== "") {
      errors.push(`src/assets/sanity: decorative slot "${key}" must have an empty alt.`);
    }
    return;
  }

  if (!alt || alt.trim().length === 0) {
    errors.push(`src/assets/sanity: slot "${key}" requires a non-empty alt.`);
    return;
  }

  if (alt.length > ALT_MAX_LENGTH) {
    errors.push(`src/assets/sanity: slot "${key}" alt exceeds ${ALT_MAX_LENGTH} characters.`);
  }

  if (alt.includes("<") || alt.includes(">")) {
    errors.push(`src/assets/sanity: slot "${key}" alt must not contain HTML.`);
  }
}

async function checkManagedMedia(
  root: string,
  options: {
    sanityEnabled: boolean;
    videoEnabled: boolean;
    errors: string[];
    warnings: string[];
    checked: string[];
  },
): Promise<void> {
  const { sanityEnabled, videoEnabled, errors, checked } = options;
  const sanityRoot = join(root, "src", "assets", "sanity");
  const managedRoot = join(sanityRoot, "overrides");
  const defaultsRoot = join(sanityRoot, "defaults");
  const stagingRoot = join(root, "src", "assets", ".sanity-staging");
  const backupRoot = join(root, "src", "assets", ".sanity-backup");
  const managedExists = await exists(managedRoot);
  const sanityExists = await exists(sanityRoot);

  if (!sanityEnabled) {
    if (sanityExists) {
      errors.push(
        "src/assets/sanity: managed media exists without integrations.sanity in page-spec.json.",
      );
    }
    return;
  }

  for (const [path, label] of [
    [stagingRoot, "src/assets/.sanity-staging"],
    [backupRoot, "src/assets/.sanity-backup"],
  ] as const) {
    if (await exists(path)) {
      errors.push(`${label}: leftover promotion directory; remove it before committing.`);
    }
  }

  const manifestPath = join(root, "src", "images", "sanity-manifest.json");
  if (!(await exists(manifestPath))) {
    if (managedExists) {
      errors.push("src/images/sanity-manifest.json is missing for committed managed media.");
    }
    return;
  }

  const manifest = await readManifest(root);
  if (!manifest || manifest.version !== 1 || typeof manifest.slots !== "object" || !manifest.slots) {
    errors.push(
      "src/images/sanity-manifest.json must use { version: 1, slots: { ... } }.",
    );
    return;
  }
  checked.push("src/images/sanity-manifest.json");

  const registry = await readRegistry(root);
  const slotMap = manifest.slots;
  const files = managedExists ? await listFiles(managedRoot) : [];

  if (registry) {
    for (const [id, slot] of registry) {
      if (typeof slot.sourcePath !== "string") {
        errors.push(`src/assets/sanity/defaults: slot "${id}" has no sourcePath.`);
        continue;
      }
      if (!(await exists(join(root, slot.sourcePath)))) {
        errors.push(`src/assets/sanity/defaults: slot "${id}" has no default at ${slot.sourcePath}.`);
      }
    }
  }

  if (await exists(defaultsRoot)) {
    for (const path of await listFiles(defaultsRoot)) {
      const relative = path.slice(root.length + 1).replaceAll("\\", "/");
      const extensionName = extension(relative);
      if (extensionName === ".svg") {
        errors.push(`${relative}: SVG stays code-only and never belongs in sanity/defaults.`);
      } else if (!MANAGED_IMAGE_EXTENSIONS.has(extensionName) && extensionName !== ".mp4") {
        errors.push(`${relative}: defaults must be WebP or MP4.`);
      } else if (extensionName === ".mp4" && !videoEnabled) {
        errors.push(`${relative}: default video requires integrations.sanity.media.video: true.`);
      }
      checked.push(relative);
    }
  }

  for (const key of Object.keys(slotMap)) {
    const entry = slotMap[key];
    if (!entry || typeof entry !== "object") {
      errors.push(`src/assets/sanity: manifest slot "${key}" is invalid.`);
      continue;
    }
    if (typeof entry.file !== "string" || entry.file.length === 0) {
      errors.push(`src/assets/sanity: manifest slot "${key}" has no file.`);
      continue;
    }

    const file = entry.file
      .replaceAll("\\", "/")
      .replace(/^src\/assets\/sanity\/(?:overrides\/)?/, "")
      .replace(/^\/+/, "");
    const absolute = join(managedRoot, ...file.split("/"));
    if (!(await exists(absolute))) {
      errors.push(`src/assets/sanity/${file}: manifest slot "${key}" has no file.`);
    }

    const slot = registry?.get(key);
    if (registry && !slot) {
      errors.push(`src/assets/sanity: manifest slot "${key}" is not in the registry.`);
    }
    validateAlt(key, entry, slot, errors);

    const extensionName = extension(file);
    if (!MANAGED_IMAGE_EXTENSIONS.has(extensionName) && extensionName !== ".mp4") {
      errors.push(`src/assets/sanity/${file}: managed media must be WebP or MP4.`);
    }
    if (extensionName === ".mp4" && !videoEnabled) {
      errors.push(
        `src/assets/sanity/${file}: managed video requires integrations.sanity.media.video: true.`,
      );
    }
    if (entry.kind !== undefined && entry.kind !== "image" && entry.kind !== "video") {
      errors.push(`src/assets/sanity: manifest slot "${key}" has an invalid kind.`);
    }
  }

  for (const path of files) {
    const relative = path
      .slice(root.length + 1)
      .replaceAll("\\", "/");
    const managedRelative = relative.replace(/^src\/assets\/sanity\/(?:overrides\/)?/, "");
    const referenced = Object.values(slotMap).some(
      (entry) =>
        typeof entry.file === "string" &&
        entry.file
          .replaceAll("\\", "/")
          .replace(/^src\/assets\/sanity\/(?:overrides\/)?/, "")
          .replace(/^\/+/, "") === managedRelative,
    );
    if (!referenced) {
      errors.push(`${relative}: managed media is not referenced by the manifest.`);
    }
    checked.push(relative);
  }

  if (managedExists) {
    for (const directory of await listDirectories(managedRoot)) {
      const entries = await readdir(directory);
      if (entries.length === 0) {
        errors.push(`${directory.slice(root.length + 1)}: empty managed directory.`);
      }
    }
  }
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
  const codeAssets = new Set(
    (spec.media ?? [])
      .filter((asset) => asset.editable === false && typeof asset.source === "string")
      .map((asset) => (asset.source as string).replaceAll("\\", "/").replace(/^\.\//, "")),
  );

  for (const legacyRoot of ["public/media", "public/sanity"]) {
    if (await exists(join(root, legacyRoot))) {
      errors.push(`${legacyRoot}: managed media belongs in src/assets/sanity, not public/.`);
    }
  }

  if (!(await exists(assetsRoot))) {
    await checkManagedMedia(root, { sanityEnabled, videoEnabled, errors, warnings, checked });
    if (errors.length > 0) return { success: false, warnings, errors, checked };
    return { success: true, warnings: ["No src/assets directory to validate."], checked };
  }

  await checkManagedMedia(root, { sanityEnabled, videoEnabled, errors, warnings, checked });

  for (const path of await listFiles(assetsRoot)) {
    const relative = path.slice(root.length + 1).replaceAll("\\", "/");
    const extensionName = extension(relative);
    if (relative.startsWith("src/assets/sanity/")) continue;
    if (relative.startsWith("src/assets/.sanity-staging/")) continue;
    if (relative.startsWith("src/assets/.sanity-backup/")) continue;
    checked.push(relative);

    if (sanityEnabled && RASTER_EXTENSIONS.has(extensionName) && !codeAssets.has(relative)) {
      errors.push(
        `${relative}: managed raster belongs in src/assets/sanity/defaults or overrides when Sanity is enabled.`,
      );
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
  for (const source of codeAssets) {
    if (!(await exists(join(root, source)))) {
      errors.push(`${source}: declared non-editable media is missing.`);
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



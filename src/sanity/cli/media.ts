import { access, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import sharp from "sharp";
import {
  ALT_MAX_LENGTH,
  getMediaSlot,
  isValidAlt,
  mediaRegistry,
  type MediaSlot,
} from "../../images/registry";
import type { QueryClient } from "./client-types";
import {
  BACKUP_ROOT,
  MANAGED_ROOT,
  MANIFEST_PATH,
  STAGING_ROOT,
  backupManaged,
  commitStaging,
  emptyManifest,
  prepareStaging,
  readManifest,
  restoreManaged,
  slotFile,
  writeManifest,
  type ManifestSlot,
  type SanityManifest,
} from "./manifest";
import { imageUrl, readImageRef } from "./media-url";

type MediaDocument = Record<string, unknown>;

export type DownloadImage = (url: string) => Promise<Buffer>;

export type PromoteMediaOptions = {
  readonly root: string;
  readonly client: QueryClient;
  readonly projectId: string;
  readonly dataset: string;
  readonly dryRun?: boolean;
  readonly allowSameAlt?: boolean;
  readonly download?: DownloadImage;
};

export type PromoteMediaResult = {
  readonly manifest: SanityManifest;
  readonly changed: boolean;
  readonly summary: readonly string[];
};

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function defaultDownload(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download ${url}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function toWebp(
  buffer: Buffer,
  slot: MediaSlot,
): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
}> {
  const image = sharp(buffer);
  const metadata = await image.metadata();
  if (!metadata.width || !metadata.height) throw new Error(`Invalid image for slot ${slot.id}.`);
  const output = await image.webp({ quality: 82 }).toBuffer();
  return { buffer: output, width: metadata.width, height: metadata.height };
}

function assertAlt(slot: MediaSlot, alt: string): void {
  if (!isValidAlt(slot, alt)) {
    const hint = slot.decorative
      ? "Decorative slots require an empty alt."
      : `Content slots require 1-${ALT_MAX_LENGTH} characters without HTML.`;
    throw new Error(`Invalid alt for slot "${slot.id}". ${hint}`);
  }
}

export async function promoteMedia(options: PromoteMediaOptions): Promise<PromoteMediaResult> {
  const document = (await options.client.fetch(
    `*[_id == "siteContent"][0]`,
  )) as MediaDocument | null;
  if (!document) throw new Error("The siteContent document is missing.");

  const previous = await readManifest(options.root);
  const nextSlots: Record<string, ManifestSlot> = {};
  const summary: string[] = [];
  let requiresSwap = false;

  const staging = options.dryRun
    ? join(options.root, STAGING_ROOT)
    : await prepareStaging(options.root);

  try {
    for (const slot of mediaRegistry) {
      const media = readImageRef(document, slot.field);
      if (!media) continue;

      assertAlt(slot, media.alt);
      const prior = previous.slots[slot.id];
      const file = slotFile(slot);
      const target = join(staging, ...file.split("/"));

      if (
        prior &&
        prior.assetRef === media.ref &&
        (await exists(join(options.root, MANAGED_ROOT, file)))
      ) {
        const updatedAt = prior.alt === media.alt ? prior.updatedAt : new Date().toISOString();
        nextSlots[slot.id] = { ...prior, alt: media.alt, updatedAt };
        if (prior.alt !== media.alt) summary.push(`alt: ${slot.id}`);
        continue;
      }

      if (
        prior &&
        prior.assetRef !== media.ref &&
        media.alt === prior.alt &&
        !options.allowSameAlt
      ) {
        throw new Error(
          `Slot "${slot.id}" changed image but kept the previous alt. Review the alt or pass --allow-same-alt.`,
        );
      }

      const download = options.download ?? defaultDownload;
      const url = imageUrl(media.ref, options.projectId, options.dataset, slot.displayWidth * 2);
      const raw = await download(url);
      const webp = await toWebp(raw, slot);
      if (!options.dryRun) {
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, webp.buffer);
      }
      const updatedAt = new Date().toISOString();
      nextSlots[slot.id] = {
        file,
        width: webp.width,
        height: webp.height,
        alt: media.alt,
        kind: "image",
        assetRef: media.ref,
        rev: media.ref,
        updatedAt,
      };
      summary.push(`image: ${slot.id}`);
      requiresSwap = true;
    }
  } catch (error) {
    if (!options.dryRun) await rm(staging, { recursive: true, force: true });
    throw error;
  }

  const next: SanityManifest = { version: 1, slots: nextSlots };
  const removed = Object.keys(previous.slots).some((id) => !nextSlots[id]);
  if (removed) requiresSwap = true;
  if (options.dryRun) return { manifest: next, changed: summary.length > 0 || removed, summary };

  if (Object.keys(nextSlots).length === 0) {
    await rm(staging, { recursive: true, force: true });
    await rm(join(options.root, MANAGED_ROOT), { recursive: true, force: true });
  } else if (requiresSwap) {
    const backup = await backupManaged(options.root);
    try {
      await commitStaging(options.root);
      await writeManifest(options.root, next);
      await rm(backup, { recursive: true, force: true });
    } catch (error) {
      await restoreManaged(options.root);
      throw error;
    }
    return { manifest: next, changed: true, summary };
  } else {
    await rm(staging, { recursive: true, force: true });
  }

  const changed = summary.length > 0 || JSON.stringify(previous) !== JSON.stringify(next);
  await writeManifest(options.root, next);
  return { manifest: next, changed, summary };
}

export type MediaCheckResult =
  | { success: true; checked: readonly string[] }
  | { success: false; errors: readonly string[]; checked: readonly string[] };

async function listManagedFiles(directory: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) return listManagedFiles(join(directory, entry.name), relative);
      return entry.isFile() ? [relative] : [];
    }),
  );
  return files.flat();
}

export async function checkMediaManifest(root: string): Promise<MediaCheckResult> {
  const errors: string[] = [];
  const checked: string[] = [];
  const raw = await readFile(join(root, MANIFEST_PATH), "utf8").catch(() => null);
  if (raw === null) {
    return { success: false, errors: [`${MANIFEST_PATH} is missing.`], checked };
  }
  const parsed = JSON.parse(raw) as { version?: unknown; slots?: unknown };
  if (parsed.version !== 1 || !parsed.slots || typeof parsed.slots !== "object") {
    return {
      success: false,
      errors: [`${MANIFEST_PATH} must use { version: 1, slots: { ... } }.`],
      checked,
    };
  }

  const manifest = await readManifest(root);
  const managed = join(root, MANAGED_ROOT);

  for (const slot of mediaRegistry) {
    const defaultPath = join(root, slot.sourcePath);
    if (!(await exists(defaultPath))) {
      errors.push(`Slot "${slot.id}" has no default at ${slot.sourcePath}.`);
    }
  }

  for (const [id, entry] of Object.entries(manifest.slots)) {
    const slot = getMediaSlot(id);
    if (!slot) errors.push(`Slot "${id}" is not in the registry.`);
    if (slot && !isValidAlt(slot, entry.alt)) errors.push(`Slot "${id}" has an invalid alt.`);
    const extension = entry.file.split(".").pop()?.toLowerCase();
    if (extension !== "webp" && extension !== "mp4") {
      errors.push(`Slot "${id}" uses an unsupported managed format.`);
    }
    const path = join(managed, ...entry.file.split("/"));
    if (!(await exists(path))) errors.push(`Slot "${id}" has no file at ${entry.file}.`);
    checked.push(entry.file);
  }

  if (await exists(managed)) {
    for (const relative of await listManagedFiles(managed)) {
      const matched = Object.values(manifest.slots).some((entry) => entry.file === relative);
      if (!matched) errors.push(`Managed file ${relative} is not in the manifest.`);
    }
  }

  for (const path of [STAGING_ROOT, BACKUP_ROOT]) {
    if (await exists(join(root, path))) errors.push(`${path} is a leftover promotion directory.`);
  }

  return errors.length > 0 ? { success: false, errors, checked } : { success: true, checked };
}

export function manifestPath(): string {
  return MANIFEST_PATH;
}

export function emptyMediaManifest(): SanityManifest {
  return emptyManifest();
}

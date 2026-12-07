import { access, copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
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
  withFsRetry,
  writeManifest,
  type ManifestSlot,
  type SanityManifest,
} from "./manifest";
import { imageUrl, readImageRef } from "./media-url";
import {
  composeSectionContentDocument,
  SECTION_TYPES,
  type SectionContentDocument,
} from "../sections";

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

function readUInt24LE(buffer: Buffer, offset: number): number {
  return buffer[offset]! | (buffer[offset + 1]! << 8) | (buffer[offset + 2]! << 16);
}

function webpDimensions(buffer: Buffer): { width: number; height: number } {
  const isWebp =
    buffer.length >= 30 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";
  if (!isWebp) throw new Error("Downloaded media is not a WebP image.");

  const chunk = buffer.toString("ascii", 12, 16);

  if (chunk === "VP8X") {
    return { width: readUInt24LE(buffer, 24) + 1, height: readUInt24LE(buffer, 27) + 1 };
  }

  if (chunk === "VP8L") {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }

  if (chunk === "VP8 ") {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }

  throw new Error("Unsupported WebP image format.");
}

function toWebp(buffer: Buffer): { buffer: Buffer; width: number; height: number } {
  return { buffer, ...webpDimensions(buffer) };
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
  const sectionDocuments = (await options.client.fetch(`*[_type in $sectionTypes]`, {
    sectionTypes: SECTION_TYPES,
  })) as SectionContentDocument[];
  const document = composeSectionContentDocument(sectionDocuments) as MediaDocument;
  if (Object.keys(document.pages as Record<string, unknown>).length === 0) {
    throw new Error("The section documents are missing.");
  }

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
        if (!options.dryRun) {
          await mkdir(dirname(target), { recursive: true });
          await copyFile(join(options.root, MANAGED_ROOT, file), target);
        }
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
      const webp = toWebp(raw);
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
    if (!options.dryRun) await withFsRetry(() => rm(staging, { recursive: true, force: true }));
    throw error;
  }

  const next: SanityManifest = { version: 1, slots: nextSlots };
  const removed = Object.keys(previous.slots).some((id) => !nextSlots[id]);
  if (removed) requiresSwap = true;
  const changed =
    summary.length > 0 || removed || JSON.stringify(previous) !== JSON.stringify(next);

  if (options.dryRun) return { manifest: next, changed, summary };

  if (Object.keys(nextSlots).length === 0) {
    await withFsRetry(() => rm(staging, { recursive: true, force: true }));
    await withFsRetry(() => rm(join(options.root, MANAGED_ROOT), { recursive: true, force: true }));
    if (changed) await writeManifest(options.root, next);
    return { manifest: next, changed, summary };
  }

  if (requiresSwap) {
    const backup = await backupManaged(options.root);
    try {
      await commitStaging(options.root);
      await writeManifest(options.root, next);
      await withFsRetry(() => rm(backup, { recursive: true, force: true }));
    } catch (error) {
      await restoreManaged(options.root);
      throw error;
    }
    return { manifest: next, changed: true, summary };
  }

  await withFsRetry(() => rm(staging, { recursive: true, force: true }));
  if (changed) await writeManifest(options.root, next);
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

async function scanDirectories(
  directory: string,
  relative: string,
): Promise<{ empty: string[]; hasContent: boolean }> {
  const entries = await readdir(directory, { withFileTypes: true });
  const empty: string[] = [];
  let hasContent = false;

  for (const entry of entries) {
    if (entry.isFile()) {
      hasContent = true;
      continue;
    }
    if (!entry.isDirectory()) continue;

    const childRelative = relative ? `${relative}/${entry.name}` : entry.name;
    const child = await scanDirectories(join(directory, entry.name), childRelative);
    if (child.hasContent) hasContent = true;
    empty.push(...child.empty);
  }

  if (!hasContent && entries.length === 0 && relative) empty.push(relative);
  return { empty, hasContent };
}

async function listEmptyDirectories(directory: string, prefix = ""): Promise<string[]> {
  return (await scanDirectories(directory, prefix)).empty;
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

  const videoEnabled = mediaRegistry.some((slot) => slot.kind === "video");

  for (const [id, entry] of Object.entries(manifest.slots)) {
    const slot = getMediaSlot(id);
    if (!slot) errors.push(`Slot "${id}" is not in the registry.`);
    if (slot && !isValidAlt(slot, entry.alt)) errors.push(`Slot "${id}" has an invalid alt.`);
    const extension = entry.file.split(".").pop()?.toLowerCase();
    if (extension !== "webp" && extension !== "mp4") {
      errors.push(`Slot "${id}" uses an unsupported managed format.`);
    }
    if (!videoEnabled && (entry.kind === "video" || extension === "mp4")) {
      errors.push(`Slot "${id}" uses video but video overrides are disabled.`);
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
    for (const relative of await listEmptyDirectories(managed)) {
      errors.push(`Managed directory ${relative} is empty.`);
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

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type ManifestSlot = {
  readonly file: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly kind: "image" | "video";
  readonly assetRef: string;
  readonly rev: string;
  readonly updatedAt: string;
};

export type SanityManifest = {
  readonly version: 1;
  readonly slots: Record<string, ManifestSlot>;
};

export const MANAGED_ROOT = "src/assets/sanity/overrides";
export const DEFAULTS_ROOT = "src/assets/sanity/defaults";
export const STAGING_ROOT = "src/assets/.sanity-staging";
export const BACKUP_ROOT = "src/assets/.sanity-backup";
export const MANIFEST_PATH = "src/images/sanity-manifest.json";

export function emptyManifest(): SanityManifest {
  return { version: 1, slots: {} };
}

export async function readManifest(root: string): Promise<SanityManifest> {
  try {
    const raw = await readFile(join(root, MANIFEST_PATH), "utf8");
    const parsed = JSON.parse(raw) as SanityManifest;
    if (parsed.version !== 1 || !parsed.slots) return emptyManifest();
    return parsed;
  } catch {
    return emptyManifest();
  }
}

export async function writeManifest(root: string, manifest: SanityManifest): Promise<void> {
  const path = join(root, MANIFEST_PATH);
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  await writeFile(temp, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await rename(temp, path);
}

export function slotFile(slot: { readonly pageId: string; readonly field: string }): string {
  const parts = slot.field.split(".");
  const section = parts[3] ?? "shared";
  const name = parts[4] ?? parts.at(-1) ?? "image";
  return `${slot.pageId}/${section}/${name}.webp`;
}

export async function prepareStaging(root: string): Promise<string> {
  const staging = join(root, STAGING_ROOT);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  return staging;
}

export async function backupManaged(root: string): Promise<string> {
  const managed = join(root, MANAGED_ROOT);
  const backup = join(root, BACKUP_ROOT);
  await rm(backup, { recursive: true, force: true });
  try {
    await rename(managed, backup);
  } catch {
    return backup;
  }
  return backup;
}

export async function restoreManaged(root: string): Promise<void> {
  const managed = join(root, MANAGED_ROOT);
  const backup = join(root, BACKUP_ROOT);
  await rm(managed, { recursive: true, force: true });
  try {
    await rename(backup, managed);
  } catch {
    return;
  }
}

export async function commitStaging(root: string): Promise<void> {
  const managed = join(root, MANAGED_ROOT);
  const staging = join(root, STAGING_ROOT);
  const backup = join(root, BACKUP_ROOT);
  await rm(managed, { recursive: true, force: true });
  await mkdir(dirname(managed), { recursive: true });
  await rename(staging, managed);
  await rm(backup, { recursive: true, force: true });
}

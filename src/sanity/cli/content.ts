import { access, cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkCopy, promoteCopy } from "./copy";
import type { QueryClient } from "./client-types";
import { checkMediaManifest, promoteMedia } from "./media";
import { MANAGED_ROOT, MANIFEST_PATH } from "./manifest";

const CONTENT_PATH = "src/static-data/site-content.ts";

export type PromoteContentOptions = {
  readonly root: string;
  readonly client: QueryClient;
  readonly projectId: string;
  readonly dataset: string;
  readonly drafts?: boolean;
  readonly dryRun?: boolean;
  readonly force?: boolean;
  readonly strict?: boolean;
  readonly allowSameAlt?: boolean;
  readonly contentPath?: string;
};

type Snapshot = {
  readonly directory: string;
  readonly managed: boolean;
  readonly manifest: boolean;
  readonly content: boolean;
};

async function pathExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function captureEntry(
  root: string,
  relative: string,
  directory: string,
  name: string,
): Promise<boolean> {
  const source = join(root, relative);
  if (!(await pathExists(source))) return false;
  await cp(source, join(directory, name), { recursive: true });
  return true;
}

async function restoreEntry(
  root: string,
  relative: string,
  directory: string,
  name: string,
  present: boolean,
): Promise<void> {
  const target = join(root, relative);
  await rm(target, { recursive: true, force: true });
  if (present) await cp(join(directory, name), target, { recursive: true });
}

async function captureSnapshot(root: string, contentPath: string): Promise<Snapshot> {
  const directory = await mkdtemp(join(tmpdir(), "sanity-content-"));
  return {
    directory,
    managed: await captureEntry(root, MANAGED_ROOT, directory, "managed"),
    manifest: await captureEntry(root, MANIFEST_PATH, directory, "manifest"),
    content: await captureEntry(root, contentPath, directory, "content"),
  };
}

async function restoreSnapshot(
  root: string,
  contentPath: string,
  snapshot: Snapshot,
): Promise<void> {
  await restoreEntry(root, MANAGED_ROOT, snapshot.directory, "managed", snapshot.managed);
  await restoreEntry(root, MANIFEST_PATH, snapshot.directory, "manifest", snapshot.manifest);
  await restoreEntry(root, contentPath, snapshot.directory, "content", snapshot.content);
}

async function cleanupSnapshot(snapshot: Snapshot): Promise<void> {
  await rm(snapshot.directory, { recursive: true, force: true });
}

export async function promoteContent(options: PromoteContentOptions): Promise<{
  readonly media: Awaited<ReturnType<typeof promoteMedia>>;
  readonly copy: Awaited<ReturnType<typeof promoteCopy>>;
}> {
  const contentPath = options.contentPath ?? CONTENT_PATH;
  const preparedCopy = await promoteCopy({
    root: options.root,
    client: options.client,
    drafts: options.drafts,
    dryRun: true,
    force: options.force,
    strict: options.strict,
    contentPath,
  });

  if (options.dryRun) {
    const media = await promoteMedia({
      root: options.root,
      client: options.client,
      projectId: options.projectId,
      dataset: options.dataset,
      dryRun: true,
      allowSameAlt: options.allowSameAlt,
    });
    return { media, copy: preparedCopy };
  }

  const snapshot = await captureSnapshot(options.root, contentPath);
  try {
    const committedMedia = await promoteMedia({
      root: options.root,
      client: options.client,
      projectId: options.projectId,
      dataset: options.dataset,
      allowSameAlt: options.allowSameAlt,
    });
    const copy = await promoteCopy({
      root: options.root,
      client: options.client,
      drafts: options.drafts,
      force: options.force,
      strict: options.strict,
      contentPath,
    });
    return { media: committedMedia, copy };
  } catch (error) {
    await restoreSnapshot(options.root, contentPath, snapshot);
    throw error;
  } finally {
    await cleanupSnapshot(snapshot);
  }
}

export async function checkContent(options: PromoteContentOptions): Promise<{
  readonly media: Awaited<ReturnType<typeof checkMediaManifest>>;
  readonly copy: Awaited<ReturnType<typeof checkCopy>>;
}> {
  const media = await checkMediaManifest(options.root);
  const copy = await checkCopy({
    root: options.root,
    client: options.client,
    drafts: options.drafts,
    force: options.force,
  });
  return { media, copy };
}

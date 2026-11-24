import { copyFile, mkdir, readdir, rename } from "node:fs/promises";
import { dirname, join } from "node:path";

async function fileExists(path: string): Promise<boolean> {
  try {
    const { access } = await import("node:fs/promises");
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function archiveRoot(changesRoot: string): string {
  return join(changesRoot, "archive");
}

export async function findArchivedChange(
  changeId: string,
  changesRoot: string,
): Promise<string | null> {
  try {
    const entries = await readdir(archiveRoot(changesRoot));
    const matches = entries
      .filter((entry) => entry === changeId || entry.endsWith(`-${changeId}`))
      .sort()
      .reverse();
    return matches[0] ? join(archiveRoot(changesRoot), matches[0]) : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export type RestoreResult = "moved" | "copied" | null;

/**
 * Makes `create-change` idempotent after a completed run. An archived change is
 * moved back (or its task files are copied into an existing active change) so a
 * rerun reads the previous plan instead of failing on the archive directory.
 */
export async function restoreArchivedChange(
  changeId: string,
  changeDir: string,
  changesRoot: string,
): Promise<RestoreResult> {
  const archived = await findArchivedChange(changeId, changesRoot);
  if (!archived) return null;

  if (await fileExists(changeDir)) {
    let copied = false;
    for (const name of ["tasks.json", "tasks.md"]) {
      const source = join(archived, name);
      const target = join(changeDir, name);
      if ((await fileExists(source)) && !(await fileExists(target))) {
        await copyFile(source, target);
        copied = true;
      }
    }

    if (copied) {
      console.warn(`♻️ Restored ${changeId} task state from ${archived}.`);
      return "copied";
    }

    console.warn(
      `⚠️ Archived change found at ${archived}; continuing with the active change. ` +
        "Run `npm run engine:cleanup` for a full reset.",
    );
    return null;
  }

  await mkdir(dirname(changeDir), { recursive: true });
  await rename(archived, changeDir);
  console.warn(`♻️ Restored archived change ${changeId} from ${archived}.`);
  return "moved";
}

import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SEED_SCRIPT = "sanity:seed";
const MEDIA_SCRIPT = "sanity:media";
const SEED_TIMEOUT_MS = 600_000;
const MEDIA_TIMEOUT_MS = 600_000;

export type BaselineSyncResult =
  | { synced: false; reason: "no-sanity" | "no-seed-script" | "no-write-token" | "no-dataset" }
  | { synced: true; command: string; mediaSynced: boolean; mediaWarning?: string }
  | { synced: false; reason: "failed"; message: string };

export type BaselineExecutor = (
  command: string,
  args: string[],
  options: { cwd: string; timeout: number },
) => Promise<void>;

export type BaselineSyncOptions = {
  repoRoot?: string;
  executor?: BaselineExecutor;
  env?: NodeJS.ProcessEnv;
  log?: (message: string) => void;
};

type PackageManifest = { scripts?: Record<string, string> };
type PageSpecLike = { integrations?: { sanity?: unknown } | null };

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export async function syncSanityBaseline(
  options: BaselineSyncOptions = {},
): Promise<BaselineSyncResult> {
  const repoRoot = options.repoRoot ?? process.cwd();
  const env = options.env ?? process.env;
  const log = options.log ?? ((message: string) => console.warn(message));
  const spec = await readJson<PageSpecLike>(join(repoRoot, "page-spec.json"));

  if (!spec?.integrations?.sanity) {
    return { synced: false, reason: "no-sanity" };
  }

  const manifest = await readJson<PackageManifest>(join(repoRoot, "package.json"));
  if (!manifest?.scripts?.[SEED_SCRIPT]) {
    return { synced: false, reason: "no-seed-script" };
  }

  if (!env.SANITY_WRITE_TOKEN) {
    return { synced: false, reason: "no-write-token" };
  }

  if (!env.SANITY_DATASET && !env.PUBLIC_SANITY_DATASET) {
    return { synced: false, reason: "no-dataset" };
  }

  const command = `npm run ${SEED_SCRIPT}`;
  log(`🌱 [sanity] Seeding the development baseline with ${command}.`);

  try {
    await (options.executor ?? executeSeed)(command, ["run", SEED_SCRIPT], {
      cwd: repoRoot,
      timeout: SEED_TIMEOUT_MS,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`⚠️ [sanity] Baseline seed failed; the task stays valid: ${message}`);
    return { synced: false, reason: "failed", message };
  }

  log("✅ [sanity] Development baseline seeded.");

  if (!manifest.scripts?.[MEDIA_SCRIPT]) {
    return { synced: true, command, mediaSynced: false };
  }

  try {
    await (options.executor ?? executeSeed)(`npm run ${MEDIA_SCRIPT}`, ["run", MEDIA_SCRIPT], {
      cwd: repoRoot,
      timeout: MEDIA_TIMEOUT_MS,
    });
    log("✅ [sanity] Development media synced from the published document.");
    return { synced: true, command, mediaSynced: true };
  } catch (error) {
    const mediaWarning = error instanceof Error ? error.message : String(error);
    log(`⚠️ [sanity] Media sync failed; components keep the code assets: ${mediaWarning}`);
    return { synced: true, command, mediaSynced: false, mediaWarning };
  }
}

const executeSeed: BaselineExecutor = async (_command, args, options) => {
  await execFileAsync(process.platform === "win32" ? "npm.cmd" : "npm", args, options);
};

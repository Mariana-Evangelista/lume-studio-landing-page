import { existsSync } from "node:fs";
import { join } from "node:path";
import { EngineFailureError } from "../failures/failure";
import {
  dependencyFilesHash,
  repositoryDependenciesStale,
  writeDependencyStamp,
} from "./dependency-state";
import {
  executeDependencyCommand,
  resolveDependencyCommand,
  verifyDependencies,
  type DependencyExecutor,
} from "./dependencies";

const SYNC_TIMEOUT_MS = 900_000;

export type DependencySyncResult =
  | { synced: false; reason: "up-to-date" | "no-lockfile" }
  | { synced: true; command: string; durationMs: number };

export type DependencySyncOptions = {
  repoRoot?: string;
  executor?: DependencyExecutor;
  force?: boolean;
  log?: (message: string) => void;
};

function stampDependencies(root: string): void {
  const hash = dependencyFilesHash(root);
  if (hash) writeDependencyStamp(root, hash);
}

/**
 * Rebuilds the repository node_modules from package-lock.json when the base
 * branch moved past the last install. Tasks that add dependencies install them
 * in a private worktree, so the shared tree is only refreshed here.
 */
export async function syncRepositoryDependencies(
  options: DependencySyncOptions = {},
): Promise<DependencySyncResult> {
  const repoRoot = options.repoRoot ?? process.cwd();
  const log = options.log ?? ((message: string) => console.warn(message));

  if (!existsSync(join(repoRoot, "package-lock.json"))) {
    return { synced: false, reason: "no-lockfile" };
  }

  if (options.force !== true && !repositoryDependenciesStale(repoRoot)) {
    return { synced: false, reason: "up-to-date" };
  }

  const command = resolveDependencyCommand(repoRoot);
  const rendered = `${command.command} ${command.args.join(" ")}`;
  const startedAt = Date.now();

  log(
    `📦 [dependencies] The repository tree is out of sync with package-lock.json; running ${rendered}.`,
  );

  try {
    await (options.executor ?? executeDependencyCommand)(command.command, command.args, {
      cwd: repoRoot,
      timeout: SYNC_TIMEOUT_MS,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new EngineFailureError({
      gate: "dependencies",
      command: rendered,
      summary: `Repository dependency sync failed. Run the same command in the repository root.\n${message}`,
      cause: error,
    });
  }

  verifyDependencies(repoRoot);
  stampDependencies(repoRoot);

  const durationMs = Date.now() - startedAt;
  log(
    `✅ [dependencies] Repository node_modules rebuilt from package-lock.json in ${Math.round(durationMs / 1000)}s.`,
  );

  return { synced: true, command: rendered, durationMs };
}

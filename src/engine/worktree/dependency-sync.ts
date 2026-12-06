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
const SYNC_ATTEMPTS = 2;
const RETRYABLE_LOCK_ERROR = /EPERM|EBUSY|ENOTEMPTY|resource busy/i;
const RETRYABLE_NETWORK_ERROR = /ETARGET|EAI_AGAIN|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up/i;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

  const executor = options.executor ?? executeDependencyCommand;
  let current = command;

  for (let attempt = 1; attempt <= SYNC_ATTEMPTS; attempt += 1) {
    try {
      await executor(current.command, current.args, {
        cwd: repoRoot,
        timeout: SYNC_TIMEOUT_MS,
      });
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const locked = RETRYABLE_LOCK_ERROR.test(message);
      const network = RETRYABLE_NETWORK_ERROR.test(message);

      if (attempt < SYNC_ATTEMPTS && (locked || network)) {
        if (network) {
          current = resolveDependencyCommand(repoRoot, {
            preferOffline: false,
            forceInstall: true,
          });
          log(
            `⚠️ [dependencies] npm registry or cache failure (attempt ${attempt} of ${SYNC_ATTEMPTS}); retrying with ${current.command} ${current.args.join(" ")}.`,
          );
        } else if (current.args[0] === "ci") {
          current = resolveDependencyCommand(repoRoot, { forceInstall: true });
          log(
            `⚠️ [dependencies] node_modules is locked (attempt ${attempt} of ${SYNC_ATTEMPTS}); switching to npm install so the existing tree is not removed.`,
          );
        } else {
          log(
            `⚠️ [dependencies] node_modules is locked (attempt ${attempt} of ${SYNC_ATTEMPTS}); retrying in 2s.`,
          );
          await wait(2000);
        }
        continue;
      }

      const currentRendered = `${current.command} ${current.args.join(" ")}`;
      const hint = locked
        ? "\nClose any editor, ESLint server, dev server or terminal holding node_modules, then retry."
        : network
          ? "\nCheck the npm registry connectivity and the cache, then retry."
          : "";
      throw new EngineFailureError({
        gate: "dependencies",
        command: currentRendered,
        summary: `Repository dependency sync failed. Run the same command in the repository root.${hint}\n${message}`,
        cause: error,
      });
    }
  }

  verifyDependencies(repoRoot);
  stampDependencies(repoRoot);

  const durationMs = Date.now() - startedAt;
  log(
    `✅ [dependencies] Repository node_modules rebuilt from package-lock.json in ${Math.round(durationMs / 1000)}s.`,
  );

  return { synced: true, command: `${current.command} ${current.args.join(" ")}`, durationMs };
}

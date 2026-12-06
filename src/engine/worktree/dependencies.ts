import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { EngineFailureError } from "../failures/failure";
import { declaredDependencies, missingDependencies } from "./dependency-state";
import { linkRepositoryModules, type DependencyLinkResult } from "./node-modules-link";

const execAsync = promisify(exec);

const INSTALL_TIMEOUT_MS = 900_000;
const RETRYABLE_NETWORK_ERROR = /ETARGET|EAI_AGAIN|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up/i;

const REQUIRED_PACKAGES = ["astro", "eslint", "playwright", "prettier", "typescript"];

export type DependencyCommand = {
  command: string;
  args: string[];
  linked?: boolean;
};

export type DependencyExecutor = (
  command: string,
  args: string[],
  options: { cwd: string; timeout: number },
) => Promise<void>;

export const executeDependencyCommand: DependencyExecutor = async (command, args, options) => {
  await execAsync([command, ...args].join(" "), options);
};

export type DependencyCommandOptions = {
  forceInstall?: boolean;
  preferOffline?: boolean;
};

export function resolveDependencyCommand(
  root: string,
  options: DependencyCommandOptions = {},
): DependencyCommand {
  const offline = options.preferOffline !== false;
  const sharedArgs = [
    "--no-audit",
    "--no-fund",
    "--include=dev",
    offline ? "--prefer-offline" : "--prefer-online",
  ];
  const hasModules = existsSync(join(root, "node_modules"));
  const hasLockfile = existsSync(join(root, "package-lock.json"));
  const command = hasLockfile && !hasModules && options.forceInstall !== true ? "ci" : "install";
  return { command: "npm", args: [command, ...sharedArgs] };
}

export function verifyDependencies(root: string): void {
  const modulesRoot = join(root, "node_modules");
  const missing = REQUIRED_PACKAGES.filter((name) => !existsSync(join(modulesRoot, name)));
  const declaredMissing = missingDependencies(
    modulesRoot,
    declaredDependencies(join(root, "package.json")),
  );
  const allMissing = [...new Set([...missing, ...declaredMissing])];

  if (allMissing.length > 0) {
    throw new EngineFailureError({
      gate: "dependencies",
      command: "npm install",
      summary: `Dependencies are incomplete. Missing packages: ${allMissing.join(", ")}.`,
    });
  }
}

function warnSkippedLink(link: DependencyLinkResult): void {
  if (link.linked || link.reason === "worktree-has-modules") return;
  console.warn(
    `⚠️  [dependencies] Reusing node_modules skipped (${link.reason}${link.detail ? `: ${link.detail}` : ""}).`,
  );
}

export async function bootstrapWorktreeDependencies(
  worktreePath: string,
  executor: DependencyExecutor = executeDependencyCommand,
  options: { repoRoot?: string; preferLink?: boolean; skipLink?: boolean } = {},
): Promise<DependencyCommand> {
  if (options.preferLink !== false && options.skipLink !== true) {
    const link = await linkRepositoryModules(worktreePath, options.repoRoot ?? process.cwd());
    if (link.linked) {
      verifyDependencies(worktreePath);
      return { command: "link", args: [link.target], linked: true };
    }
    warnSkippedLink(link);
  } else if (options.skipLink === true) {
    console.warn(
      "📦 [dependencies] This task may install packages; installing a private node_modules to keep the repository tree untouched.",
    );
  }

  let current = resolveDependencyCommand(worktreePath);

  try {
    await executor(current.command, current.args, {
      cwd: worktreePath,
      timeout: INSTALL_TIMEOUT_MS,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!RETRYABLE_NETWORK_ERROR.test(message)) {
      throw new EngineFailureError({
        gate: "dependencies",
        command: `${current.command} ${current.args.join(" ")}`,
        summary: `Worktree dependency bootstrap failed. Run the same command in the repository template.\n${message}`,
        cause: error,
      });
    }

    const retry = resolveDependencyCommand(worktreePath, { preferOffline: false });
    console.warn(
      `⚠️ [dependencies] npm registry or cache failure; retrying with ${retry.command} ${retry.args.join(" ")}.`,
    );

    try {
      await executor(retry.command, retry.args, {
        cwd: worktreePath,
        timeout: INSTALL_TIMEOUT_MS,
      });
      current = retry;
    } catch (retryError) {
      const retryMessage = retryError instanceof Error ? retryError.message : String(retryError);
      throw new EngineFailureError({
        gate: "dependencies",
        command: `${retry.command} ${retry.args.join(" ")}`,
        summary: `Worktree dependency bootstrap failed after a prefer-online retry. Run the same command in the repository template.\n${retryMessage}`,
        cause: retryError,
      });
    }
  }

  verifyDependencies(worktreePath);
  return current;
}

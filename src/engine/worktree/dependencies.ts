import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { EngineFailureError } from "../failures/failure";
import { linkRepositoryModules } from "./node-modules-link";

const execAsync = promisify(exec);

const INSTALL_TIMEOUT_MS = 900_000;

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

const executeCommand: DependencyExecutor = async (command, args, options) => {
  await execAsync([command, ...args].join(" "), options);
};

export function resolveDependencyCommand(worktreePath: string): DependencyCommand {
  const sharedArgs = ["--no-audit", "--no-fund", "--include=dev", "--prefer-offline"];
  const command = existsSync(join(worktreePath, "package-lock.json")) ? "ci" : "install";
  return { command: "npm", args: [command, ...sharedArgs] };
}

export function verifyWorktreeDependencies(worktreePath: string): void {
  const missing = REQUIRED_PACKAGES.filter(
    (name) => !existsSync(join(worktreePath, "node_modules", name)),
  );

  if (missing.length > 0) {
    throw new EngineFailureError({
      gate: "dependencies",
      command: "npm ci",
      summary: `Worktree dependencies are incomplete. Missing packages: ${missing.join(", ")}.`,
    });
  }
}

export async function bootstrapWorktreeDependencies(
  worktreePath: string,
  executor: DependencyExecutor = executeCommand,
  options: { repoRoot?: string; preferLink?: boolean } = {},
): Promise<DependencyCommand> {
  if (options.preferLink !== false) {
    const link = await linkRepositoryModules(worktreePath, options.repoRoot ?? process.cwd());
    if (link.linked) {
      verifyWorktreeDependencies(worktreePath);
      return { command: "link", args: [link.target], linked: true };
    }
    if (link.reason !== "worktree-has-modules") {
      console.warn(
        `⚠️  [dependencies] Reusing node_modules skipped (${link.reason}${link.detail ? `: ${link.detail}` : ""}).`,
      );
    }
  }

  const command = resolveDependencyCommand(worktreePath);
  const rendered = `${command.command} ${command.args.join(" ")}`;

  try {
    await executor(command.command, command.args, {
      cwd: worktreePath,
      timeout: INSTALL_TIMEOUT_MS,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new EngineFailureError({
      gate: "dependencies",
      command: rendered,
      summary: `Worktree dependency bootstrap failed. Run the same command in the repository template.\n${message}`,
      cause: error,
    });
  }

  verifyWorktreeDependencies(worktreePath);
  return command;
}

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { EngineFailureError } from "../failures/failure";

const execFileAsync = promisify(execFile);

const INSTALL_TIMEOUT_MS = 900_000;

const REQUIRED_PACKAGES = ["astro", "eslint", "playwright", "prettier", "typescript"];

export type DependencyCommand = {
  command: string;
  args: string[];
};

export type DependencyExecutor = (
  command: string,
  args: string[],
  options: { cwd: string; timeout: number; shell: true },
) => Promise<void>;

const executeCommand: DependencyExecutor = async (command, args, options) => {
  await execFileAsync(command, args, options);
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
): Promise<DependencyCommand> {
  const command = resolveDependencyCommand(worktreePath);
  const rendered = `${command.command} ${command.args.join(" ")}`;

  try {
    await executor(command.command, command.args, {
      cwd: worktreePath,
      timeout: INSTALL_TIMEOUT_MS,
      shell: true,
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

import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const LEDGER_PATH = join(".workflow", "validation-ledger.json");

export type VisualValidation = {
  status: "passed" | "failed";
  diffRatio: number;
  heightDeltaRatio: number;
};

export type ValidationLedger = {
  version: 1;
  updatedAt: string;
  commitSha?: string;
  behavior?: "passed" | "failed";
  viewports: Record<string, VisualValidation>;
};

function emptyLedger(): ValidationLedger {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    viewports: {},
  };
}

export function ledgerPath(worktreePath: string): string {
  return join(worktreePath, LEDGER_PATH);
}

export async function readValidationLedger(worktreePath: string): Promise<ValidationLedger> {
  try {
    const raw = await readFile(ledgerPath(worktreePath), "utf8");
    const parsed = JSON.parse(raw) as Partial<ValidationLedger>;
    return {
      version: 1,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      commitSha: parsed.commitSha,
      behavior: parsed.behavior === "passed" || parsed.behavior === "failed" ? parsed.behavior : undefined,
      viewports: parsed.viewports ?? {},
    };
  } catch {
    return emptyLedger();
  }
}

export async function writeValidationLedger(
  worktreePath: string,
  ledger: ValidationLedger,
): Promise<void> {
  await mkdir(join(worktreePath, ".workflow"), { recursive: true });
  await writeFile(ledgerPath(worktreePath), `${JSON.stringify(ledger, null, 2)}\n`, "utf8");
}

export async function headSha(worktreePath: string): Promise<string | undefined> {
  try {
    const result = await execFileAsync("git", ["rev-parse", "HEAD"], {
      cwd: worktreePath,
      timeout: 30_000,
    });
    return result.stdout.trim() || undefined;
  } catch {
    return undefined;
  }
}

export async function changedFilesSince(
  worktreePath: string,
  sinceSha?: string,
): Promise<string[]> {
  if (!sinceSha) {
    return [];
  }

  try {
    const result = await execFileAsync("git", ["diff", "--name-only", `${sinceSha}..HEAD`], {
      cwd: worktreePath,
      timeout: 30_000,
    });
    return result.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function requiresGlobalConfirmation(files: string[], sectionId: string): boolean {
  const sectionRoot = `src/components/sections/${sectionId}/`;
  const assetRoot = `src/assets/${sectionId}/`;

  return files.some(
    (file) =>
      !file.startsWith(".workflow/") &&
      !file.startsWith("tests/") &&
      !file.startsWith(sectionRoot) &&
      !file.startsWith(assetRoot),
  );
}

export function failedViewports(ledger: ValidationLedger): string[] {
  return Object.entries(ledger.viewports)
    .filter(([, value]) => value.status === "failed")
    .map(([viewport]) => viewport);
}

export function passedViewports(ledger: ValidationLedger): string[] {
  return Object.entries(ledger.viewports)
    .filter(([, value]) => value.status === "passed")
    .map(([viewport]) => viewport);
}

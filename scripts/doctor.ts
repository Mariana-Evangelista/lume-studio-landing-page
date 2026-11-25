import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export type DoctorStatus = "ok" | "warn" | "error";

export type DoctorCheck = {
  name: string;
  status: DoctorStatus;
  detail: string;
};

const MIN_NODE_VERSION = "22.23.4";
const DEFAULT_PORTS = [4321, 4322];
const REQUIRED_FILES = [
  "package.json",
  "astro.config.mjs",
  "tsconfig.json",
  "playwright.config.ts",
  "page-spec.json",
];

type PackageJson = {
  scripts?: Record<string, string>;
};

export function parseVersion(value: string): number[] {
  return value
    .replace(/^v/, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0));
}

export function isVersionAtLeast(actual: string, minimum: string): boolean {
  const actualParts = parseVersion(actual);
  const minimumParts = parseVersion(minimum);

  for (let index = 0; index < Math.max(actualParts.length, minimumParts.length); index += 1) {
    const actualPart = actualParts[index] ?? 0;
    const minimumPart = minimumParts[index] ?? 0;
    if (actualPart > minimumPart) return true;
    if (actualPart < minimumPart) return false;
  }

  return true;
}

function commandVersion(command: string, args: readonly string[]): string | null {
  try {
    const output = execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return output.split(/\r?\n/)[0]?.trim() || null;
  } catch {
    return null;
  }
}

async function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "127.0.0.1");
  });
}

export function findMissingScriptTargets(
  packageJson: PackageJson,
  cwd: string,
): { script: string; target: string }[] {
  const missing: { script: string; target: string }[] = [];

  for (const [script, command] of Object.entries(packageJson.scripts ?? {})) {
    const matches = command.matchAll(/(?:^|\s)(scripts[\\/][^\s"']+\.(?:ts|js|mts|cts))/g);
    for (const match of matches) {
      const target = match[1];
      if (!existsSync(join(cwd, target))) {
        missing.push({ script, target });
      }
    }
  }

  return missing;
}

async function readPackageJson(cwd: string): Promise<PackageJson | null> {
  try {
    return JSON.parse(await readFile(join(cwd, "package.json"), "utf8")) as PackageJson;
  } catch {
    return null;
  }
}

export async function runDoctor(cwd = process.cwd()): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];

  checks.push({
    name: "Node.js",
    status: isVersionAtLeast(process.versions.node, MIN_NODE_VERSION) ? "ok" : "error",
    detail: `v${process.versions.node} (minimum v${MIN_NODE_VERSION})`,
  });

  for (const [name, command, args] of [
    ["git", "git", ["--version"]],
    ["gh", "gh", ["--version"]],
    ["opencode", "opencode", ["--version"]],
  ] as const) {
    const version = commandVersion(command, args);
    checks.push({
      name,
      status: version ? "ok" : name === "git" ? "error" : "warn",
      detail: version ?? "not found in PATH",
    });
  }

  for (const file of REQUIRED_FILES) {
    const exists = existsSync(join(cwd, file));
    checks.push({
      name: `file: ${file}`,
      status: exists ? "ok" : "error",
      detail: exists ? "present" : "missing",
    });
  }

  const packageJson = await readPackageJson(cwd);
  if (!packageJson) {
    checks.push({
      name: "package.json scripts",
      status: "error",
      detail: "could not read package.json",
    });
  } else {
    const missing = findMissingScriptTargets(packageJson, cwd);
    checks.push({
      name: "package.json script targets",
      status: missing.length === 0 ? "ok" : "error",
      detail:
        missing.length === 0
          ? "all local script targets exist"
          : missing.map((item) => `${item.script} -> ${item.target}`).join("; "),
    });
  }

  const prototypeDir = join(cwd, "prototype");
  if (!existsSync(prototypeDir)) {
    checks.push({
      name: "prototype package",
      status: "warn",
      detail: "prototype/ not present yet (expected after design handoff)",
    });
  } else {
    const required = ["index.html", "screenshots", "copy.json"];
    const missing = required.filter((entry) => !existsSync(join(prototypeDir, entry)));
    checks.push({
      name: "prototype package",
      status: missing.length === 0 ? "ok" : "error",
      detail:
        missing.length === 0
          ? "index.html, screenshots and copy.json present"
          : `missing: ${missing.join(", ")}`,
    });
  }

  const authStatus = commandVersion("gh", ["auth", "status"]);
  checks.push({
    name: "gh auth",
    status: authStatus ? "ok" : "warn",
    detail: authStatus ?? "not authenticated",
  });

  for (const port of DEFAULT_PORTS) {
    const free = await isPortFree(port);
    checks.push({
      name: `port ${port}`,
      status: free ? "ok" : "warn",
      detail: free ? "free" : "in use (stop the server before running gates)",
    });
  }

  return checks;
}

function printChecks(checks: DoctorCheck[]): void {
  const icons: Record<DoctorStatus, string> = {
    ok: "OK",
    warn: "WARN",
    error: "ERROR",
  };

  for (const check of checks) {
    console.warn(`[${icons[check.status]}] ${check.name}: ${check.detail}`);
  }
}

async function main(): Promise<void> {
  const strict = process.argv.includes("--strict");
  const checks = await runDoctor();
  printChecks(checks);

  const errors = checks.filter((check) => check.status === "error");
  const warnings = checks.filter((check) => check.status === "warn");

  if (errors.length > 0 || (strict && warnings.length > 0)) {
    process.exitCode = 1;
  }
}

const entryPoint = process.argv[1];
if (entryPoint && import.meta.url === pathToFileURL(entryPoint).href) {
  await main();
}

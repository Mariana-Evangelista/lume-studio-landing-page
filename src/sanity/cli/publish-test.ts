import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeClient } from "./client";

const execFileAsync = promisify(execFile);

async function writeStatus(status: string, reason = ""): Promise<void> {
  const now = new Date().toISOString();
  await writeClient().createOrReplace({
    _id: "deploymentStatus",
    _type: "deploymentStatus",
    environment: "development",
    status,
    documentRev: process.env.PUBLISH_REV ?? "",
    requestedRev: process.env.PUBLISH_REV ?? "",
    deployedRev: "",
    deploymentId: "",
    readyState: status,
    requestedAt: now,
    finishedAt: now,
    deployUrl: "",
    runUrl: "",
    failureReason: reason,
  });
}

async function run(command: string, args: string[]): Promise<void> {
  await execFileAsync(process.platform === "win32" ? `${command}.cmd` : command, args, {
    cwd: process.cwd(),
    timeout: 900_000,
    maxBuffer: 20 * 1024 * 1024,
  });
}

async function main(): Promise<void> {
  await writeStatus("testing");
  try {
    await run("npm", ["run", "sanity:content:pull", "--", "--force", "--strict"]);
    await run("npm", ["run", "sanity:media:check"]);
    await run("npm", ["run", "typecheck"]);
    await run("npm", ["run", "build"]);
    await run("npx", ["playwright", "test", "tests/project/e2e"]);
    await writeStatus("tested");
    console.warn("Development publish test passed.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await writeStatus("failed", message);
    throw error;
  }
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

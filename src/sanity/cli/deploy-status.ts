import { writeClient } from "./client";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const status = arg("status") ?? "failed";
  const rev = arg("rev") ?? "";
  const now = new Date().toISOString();
  const document = {
    _id: "deploymentStatus",
    _type: "deploymentStatus",
    environment: process.env.SANITY_ENV ?? "production",
    status,
    documentRev: rev,
    requestedRev: rev,
    deployedRev: status === "deployed" ? rev : "",
    deploymentId: process.env.deploymentId ?? "",
    readyState: status,
    requestedAt: now,
    finishedAt: now,
    deployUrl: arg("url") ?? "",
    runUrl: process.env.GITHUB_SERVER_URL
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : "",
    failureReason: arg("reason") ?? "",
  };
  await writeClient().createOrReplace(document);
  console.warn(`deploymentStatus: ${status}`);
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

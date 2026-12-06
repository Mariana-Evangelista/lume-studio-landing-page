import { pathToFileURL } from "node:url";
import { writeClient } from "./client";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

export type DeploymentStatusInput = {
  status: string;
  rev: string;
  environment?: string;
  deploymentId?: string;
  deployUrl?: string;
  runUrl?: string;
  failureReason?: string;
  now?: string;
};

export type DeploymentStatusDocument = {
  _id: "deploymentStatus";
  _type: "deploymentStatus";
  environment: string;
  status: string;
  documentRev: string;
  requestedRev: string;
  deployedRev: string;
  deploymentId: string;
  readyState: string;
  requestedAt: string;
  finishedAt: string;
  deployUrl: string;
  runUrl: string;
  failureReason: string;
};

export function buildDeploymentStatus(input: DeploymentStatusInput): DeploymentStatusDocument {
  const now = input.now ?? new Date().toISOString();
  return {
    _id: "deploymentStatus",
    _type: "deploymentStatus",
    environment: input.environment ?? "production",
    status: input.status,
    documentRev: input.rev,
    requestedRev: input.rev,
    deployedRev: input.status === "deployed" ? input.rev : "",
    deploymentId: input.deploymentId ?? "",
    readyState: input.status,
    requestedAt: now,
    finishedAt: now,
    deployUrl: input.deployUrl ?? "",
    runUrl: input.runUrl ?? "",
    failureReason: input.failureReason ?? "",
  };
}

async function main(): Promise<void> {
  const status = arg("status") ?? "failed";
  const rev = arg("rev") ?? "";
  const document = buildDeploymentStatus({
    status,
    rev,
    environment: process.env.SANITY_ENV ?? "production",
    deploymentId: process.env.deploymentId,
    deployUrl: arg("url"),
    runUrl: process.env.GITHUB_SERVER_URL
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : "",
    failureReason: arg("reason"),
  });
  await writeClient().createOrReplace(document);
  console.warn(`deploymentStatus: ${status}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

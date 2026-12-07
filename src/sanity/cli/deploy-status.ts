import { pathToFileURL } from "node:url";
import {
  createDeploymentSteps,
  deploymentProgress,
  type DeploymentMode,
  type DeploymentStepRecord,
} from "../status";
import { updateDeploymentStatus } from "./status";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

export type DeploymentStatusInput = {
  status: string;
  rev: string;
  environment?: string;
  mode?: DeploymentMode;
  step?: string;
  progress?: number;
  steps?: readonly DeploymentStepRecord[];
  deploymentId?: string;
  deployUrl?: string;
  runUrl?: string;
  failureReason?: string;
  failureCode?: string;
  failureDetail?: string;
  requestedAt?: string;
  updatedAt?: string;
  now?: string;
};

export type DeploymentStatusDocument = {
  _id: "deploymentStatus";
  _type: "deploymentStatus";
  environment: string;
  status: string;
  mode: DeploymentMode;
  step: string;
  progress: number;
  steps: readonly DeploymentStepRecord[];
  documentRev: string;
  requestedRev: string;
  deployedRev: string;
  deploymentId: string;
  readyState: string;
  requestedAt: string;
  updatedAt: string;
  finishedAt: string;
  deployUrl: string;
  runUrl: string;
  failureReason: string;
  failureCode: string;
  failureDetail: string;
};

export function buildDeploymentStatus(input: DeploymentStatusInput): DeploymentStatusDocument {
  const now = input.now ?? new Date().toISOString();
  const mode = input.mode ?? "deploy";
  const steps = input.steps ?? createDeploymentSteps(mode);
  return {
    _id: "deploymentStatus",
    _type: "deploymentStatus",
    environment: input.environment ?? "production",
    status: input.status,
    mode,
    step: input.step ?? "",
    progress: input.progress ?? deploymentProgress(steps),
    steps,
    documentRev: input.rev,
    requestedRev: input.rev,
    deployedRev: input.status === "deployed" ? input.rev : "",
    deploymentId: input.deploymentId ?? "",
    readyState: input.status,
    requestedAt: input.requestedAt ?? now,
    updatedAt: input.updatedAt ?? now,
    finishedAt: now,
    deployUrl: input.deployUrl ?? "",
    runUrl: input.runUrl ?? "",
    failureReason: input.failureReason ?? "",
    failureCode: input.failureCode ?? "",
    failureDetail: input.failureDetail ?? "",
  };
}

async function main(): Promise<void> {
  const status = arg("status") ?? "failed";
  const rev = arg("rev") ?? "";
  const mode = (arg("mode") as DeploymentMode | undefined) ?? "deploy";
  const progress = arg("progress");
  const document = await updateDeploymentStatus({
    status,
    rev,
    mode,
    environment: process.env.SANITY_ENV ?? "production",
    step: arg("step"),
    progress: progress === undefined ? undefined : Number(progress),
    deploymentId: process.env.deploymentId,
    deployUrl: arg("url"),
    runUrl: process.env.GITHUB_SERVER_URL
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : "",
    failureReason: arg("reason"),
    failureCode: arg("failure-code"),
    failureDetail: arg("failure-detail"),
  });
  console.warn(`deploymentStatus: ${document.status}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}

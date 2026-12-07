import {
  createDeploymentSteps,
  deploymentProgress,
  updateDeploymentStep,
  type DeploymentMode,
  type DeploymentStatusRecord,
  type DeploymentStepRecord,
} from "../status";
import { writeClient } from "./client";

export type DeploymentStatusPatch = {
  readonly status: string;
  readonly rev?: string;
  readonly mode?: DeploymentMode;
  readonly environment?: string;
  readonly step?: string;
  readonly progress?: number;
  readonly steps?: readonly DeploymentStepRecord[];
  readonly readyState?: string;
  readonly deploymentId?: string;
  readonly deployUrl?: string;
  readonly runUrl?: string;
  readonly failureReason?: string;
  readonly failureCode?: string;
  readonly failureDetail?: string;
  readonly restart?: boolean;
};

const TERMINAL_STATUSES = new Set(["tested", "deployed", "failed", "disabled"]);

export async function readDeploymentStatus(): Promise<DeploymentStatusRecord | null> {
  return (await writeClient().fetch(
    `*[_id == "deploymentStatus"][0]`,
  )) as DeploymentStatusRecord | null;
}

export async function updateDeploymentStatus(
  patch: DeploymentStatusPatch,
): Promise<DeploymentStatusRecord> {
  const client = writeClient();
  const existing = (await client.fetch(
    `*[_id == "deploymentStatus"][0]`,
  )) as DeploymentStatusRecord | null;
  const now = new Date().toISOString();
  const terminal = TERMINAL_STATUSES.has(patch.status);
  const requestedAt = patch.restart ? now : existing?.requestedAt || now;
  const mode: DeploymentMode =
    patch.mode ??
    (existing?.mode === "test" || existing?.mode === "deploy" ? existing.mode : "deploy");
  let steps = patch.steps ?? existing?.steps ?? createDeploymentSteps(mode);
  const runningStep = steps.find((step) => step.status === "running")?.id;
  const targetStep = patch.step ?? runningStep;

  if (!patch.steps && targetStep) {
    const stepStatus =
      patch.status === "failed"
        ? "failed"
        : ["tested", "deployed"].includes(patch.status)
          ? "passed"
          : "running";
    steps = updateDeploymentStep(steps, targetStep, stepStatus);
  }

  if (!patch.steps && ["tested", "deployed"].includes(patch.status)) {
    steps = steps.map((step) => ({
      ...step,
      status: "passed",
      finishedAt: step.finishedAt || now,
    }));
  }

  const currentStep = patch.step ?? steps.find((step) => step.status === "running")?.id ?? "";

  const document = {
    _id: "deploymentStatus",
    _type: "deploymentStatus",
    environment: patch.environment ?? existing?.environment ?? "development",
    status: patch.status,
    mode,
    step: currentStep,
    progress: patch.progress ?? deploymentProgress(steps),
    steps,
    documentRev: patch.rev ?? existing?.documentRev ?? "",
    requestedRev: patch.rev ?? existing?.requestedRev ?? "",
    deployedRev:
      patch.status === "deployed"
        ? (patch.rev ?? existing?.deployedRev ?? "")
        : (existing?.deployedRev ?? ""),
    deploymentId: patch.deploymentId ?? existing?.deploymentId ?? "",
    readyState: patch.readyState ?? patch.status,
    requestedAt,
    updatedAt: now,
    finishedAt: terminal ? now : patch.status === "queued" ? "" : (existing?.finishedAt ?? ""),
    deployUrl: patch.deployUrl ?? existing?.deployUrl ?? "",
    runUrl: patch.runUrl ?? existing?.runUrl ?? "",
    failureReason:
      patch.status === "failed" || patch.status === "disabled" ? (patch.failureReason ?? "") : "",
    failureCode: patch.status === "failed" ? (patch.failureCode ?? "") : "",
    failureDetail: patch.status === "failed" ? (patch.failureDetail ?? "") : "",
  };

  await client.createOrReplace(document);
  return document;
}

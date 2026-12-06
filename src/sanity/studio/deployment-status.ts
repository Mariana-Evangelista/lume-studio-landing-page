export type DeploymentStatusRecord = {
  status?: string;
  environment?: string;
  documentRev?: string;
  requestedRev?: string;
  deployedRev?: string;
  deploymentId?: string;
  readyState?: string;
  requestedAt?: string;
  finishedAt?: string;
  deployUrl?: string;
  runUrl?: string;
  failureReason?: string;
};

export type DeploymentPollResult = {
  record: DeploymentStatusRecord | null;
  timedOut: boolean;
};

export type DeploymentPollOptions = {
  fetchStatus: () => Promise<DeploymentStatusRecord | null>;
  timeoutMs?: number;
  intervalMs?: number;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
};

export const DEPLOYMENT_STATUS_QUERY = `*[_id == "deploymentStatus"][0]`;
export const DEPLOYMENT_STATUS_TIMEOUT_MS = 90_000;
export const DEPLOYMENT_STATUS_TEST_TIMEOUT_MS = 900_000;
export const DEPLOYMENT_STATUS_INTERVAL_MS = 5_000;

const PENDING_STATUSES = new Set(["queued", "testing", "building", "deploying", "requested"]);

const STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  testing: "Running tests",
  building: "Building",
  deploying: "Deploying",
  deployed: "Deployed",
  tested: "Tests passed",
  failed: "Failed",
  disabled: "Deployment disabled",
};

export function isPendingDeploymentStatus(status: string | undefined): boolean {
  return status !== undefined && PENDING_STATUSES.has(status);
}

export function deploymentStatusLabel(status: string | undefined): string {
  if (!status) return "No status yet";
  return STATUS_LABELS[status] ?? status;
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function pollDeploymentStatus({
  fetchStatus,
  timeoutMs = DEPLOYMENT_STATUS_TIMEOUT_MS,
  intervalMs = DEPLOYMENT_STATUS_INTERVAL_MS,
  now = Date.now,
  sleep = defaultSleep,
}: DeploymentPollOptions): Promise<DeploymentPollResult> {
  const startedAt = now();

  for (;;) {
    const record = await fetchStatus();
    if (!record) return { record: null, timedOut: false };
    if (!isPendingDeploymentStatus(record.status)) return { record, timedOut: false };
    if (now() - startedAt >= timeoutMs) return { record, timedOut: true };
    await sleep(intervalMs);
  }
}

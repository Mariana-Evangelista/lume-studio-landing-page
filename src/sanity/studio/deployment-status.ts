export * from "../status";

import { isPendingDeploymentStatus, type DeploymentStatusRecord } from "../status";

export type DeploymentPollResult = {
  record: DeploymentStatusRecord | null;
  timedOut: boolean;
};

export type DeploymentPollOptions = {
  fetchStatus: () => Promise<DeploymentStatusRecord | null>;
  onUpdate?: (record: DeploymentStatusRecord) => void;
  timeoutMs?: number;
  intervalMs?: number;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
};

export const DEPLOYMENT_STATUS_QUERY = `*[_id == "deploymentStatus"][0]`;
export const DEPLOYMENT_STATUS_TIMEOUT_MS = 90_000;
export const DEPLOYMENT_STATUS_TEST_TIMEOUT_MS = 900_000;
export const DEPLOYMENT_STATUS_INTERVAL_MS = 5_000;

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function pollDeploymentStatus({
  fetchStatus,
  onUpdate,
  timeoutMs = DEPLOYMENT_STATUS_TIMEOUT_MS,
  intervalMs = DEPLOYMENT_STATUS_INTERVAL_MS,
  now = Date.now,
  sleep = defaultSleep,
}: DeploymentPollOptions): Promise<DeploymentPollResult> {
  const startedAt = now();

  for (;;) {
    const record = await fetchStatus();
    if (!record) return { record: null, timedOut: false };
    onUpdate?.(record);
    if (!isPendingDeploymentStatus(record.status)) return { record, timedOut: false };
    if (now() - startedAt >= timeoutMs) return { record, timedOut: true };
    await sleep(intervalMs);
  }
}

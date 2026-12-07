import { useCallback, useEffect, useRef, useState } from "react";
import { useClient } from "sanity";
import { SANITY_API_VERSION } from "../config";
import {
  DEPLOYMENT_STATUS_QUERY,
  DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
  pollDeploymentStatus,
  type DeploymentStatusRecord,
} from "./deployment-status";
import { DeploymentStatusSummary } from "./status-summary";

type BannerState = {
  record: DeploymentStatusRecord | null;
  timedOut: boolean;
  failed: boolean;
};

const INITIAL_STATE: BannerState = {
  record: null,
  timedOut: false,
  failed: false,
};

export function DeploymentStatusBanner() {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const refreshButtonRef = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<BannerState | null>(null);

  const loadStatus = useCallback(
    async (isCancelled: () => boolean): Promise<void> => {
      try {
        const result = await pollDeploymentStatus({
          timeoutMs: DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
          intervalMs: 3_000,
          onUpdate: (record) => {
            if (isCancelled()) return;
            setState({ record, timedOut: false, failed: false });
          },
          fetchStatus: () => client.fetch<DeploymentStatusRecord | null>(DEPLOYMENT_STATUS_QUERY),
        });
        if (isCancelled()) return;
        setState({ record: result.record, timedOut: result.timedOut, failed: false });
      } catch {
        if (isCancelled()) return;
        setState({ ...INITIAL_STATE, failed: true });
      }
    },
    [client],
  );

  useEffect(() => {
    let cancelled = false;
    void loadStatus(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [loadStatus]);

  useEffect(() => {
    const button = refreshButtonRef.current;
    if (!button) return;

    function handleRefresh(): void {
      setState(null);
      void loadStatus(() => false);
    }

    button.addEventListener("click", handleRefresh);

    return () => {
      button.removeEventListener("click", handleRefresh);
    };
  }, [loadStatus]);

  return (
    <section aria-label="Deployment status">
      {state === null ? <p role="status">Loading deployment status.</p> : null}
      {state?.failed ? <p role="status">Deployment status is unavailable.</p> : null}
      {state && !state.failed ? (
        <DeploymentStatusSummary record={state.record} timedOut={state.timedOut} />
      ) : null}
      <button type="button" ref={refreshButtonRef}>
        Refresh status
      </button>
    </section>
  );
}

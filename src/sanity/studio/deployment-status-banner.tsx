import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Flex, Stack } from "@sanity/ui";
import { RefreshIcon } from "@sanity/icons/Refresh";
import { useClient } from "sanity";
import { SANITY_API_VERSION } from "../config";
import {
  DEPLOYMENT_STATUS_QUERY,
  DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
  pollDeploymentStatus,
  type DeploymentStatusRecord,
} from "./deployment-status";
import { buildProgressView } from "./publish-progress";
import { DeploymentStatusSummary, PublicSiteButton } from "./status-summary";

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
  const refreshRef = useRef<HTMLDivElement>(null);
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

  const refresh = useCallback((): void => {
    setState(null);
    void loadStatus(() => false);
  }, [loadStatus]);

  useEffect(() => {
    const control = refreshRef.current;
    if (!control) return;

    control.addEventListener("click", refresh);

    return () => {
      control.removeEventListener("click", refresh);
    };
  }, [refresh]);

  const loading = state === null;
  const view = buildProgressView(state?.record ?? null);
  const showSite = Boolean(state && !state.failed && view.showSite);

  return (
    <Stack gap={4}>
      <section aria-label="Deployment status">
        {loading ? <p role="status">Loading deployment status.</p> : null}
        {state?.failed ? <p role="status">Deployment status is unavailable.</p> : null}
        {state && !state.failed ? (
          <DeploymentStatusSummary
            record={state.record}
            timedOut={state.timedOut}
            showSiteButton={false}
          />
        ) : null}
      </section>
      <Flex align="center" gap={2} justify="flex-start">
        {showSite ? <PublicSiteButton /> : null}
        <div ref={refreshRef}>
          <Button
            type="button"
            mode="default"
            tone="primary"
            icon={RefreshIcon}
            text={loading ? "Refreshing status" : "Refresh status"}
            fontSize={1}
            disabled={loading}
          />
        </div>
      </Flex>
    </Stack>
  );
}

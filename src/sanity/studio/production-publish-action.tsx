import { useState } from "react";
import { useClient, useDocumentOperation, type DocumentActionComponent } from "sanity";
import { SANITY_API_VERSION, SANITY_PUBLISH_MODE } from "../config";
import { SECTION_TYPES } from "../sections";
import {
  DEPLOYMENT_STATUS_QUERY,
  DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
  pollDeploymentStatus,
  type DeploymentPollResult,
  type DeploymentStatusRecord,
} from "./deployment-status";
import { DeploymentStatusSummary } from "./status-summary";

type ProductionPublishState =
  | { phase: "idle" }
  | { phase: "publishing" }
  | { phase: "waiting" }
  | { phase: "running"; record: DeploymentStatusRecord | null }
  | { phase: "published" }
  | { phase: "finished"; result: DeploymentPollResult }
  | { phase: "failed"; message: string };

const IDLE_STATE: ProductionPublishState = { phase: "idle" };
const PUBLISH_POLL_INTERVAL_MS = 300;
const PUBLISH_POLL_ATTEMPTS = 40;
const STATUS_WAIT_TIMEOUT_MS = 90_000;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function hasNewStatus(
  record: DeploymentStatusRecord | null,
  publishedRev: string,
  previousStatus: DeploymentStatusRecord | null,
): boolean {
  return Boolean(
    record &&
    (record.documentRev === publishedRev ||
      record.requestedRev === publishedRev ||
      record.requestedAt !== previousStatus?.requestedAt),
  );
}

function ProductionPublishProgress({ state }: { state: ProductionPublishState }) {
  if (state.phase === "publishing") {
    return <DeploymentStatusSummary record={null} phase="publishing" />;
  }
  if (state.phase === "waiting") {
    return <DeploymentStatusSummary record={null} phase="waiting" />;
  }
  if (state.phase === "running") {
    return state.record ? (
      <DeploymentStatusSummary record={state.record} />
    ) : (
      <DeploymentStatusSummary record={null} phase="waiting" />
    );
  }
  if (state.phase === "published") {
    return <DeploymentStatusSummary record={null} phase="published" />;
  }
  if (state.phase === "finished") {
    return (
      <DeploymentStatusSummary record={state.result.record} timedOut={state.result.timedOut} />
    );
  }
  if (state.phase === "failed") {
    return <p role="status">{state.message}</p>;
  }
  return <DeploymentStatusSummary record={null} />;
}

export const ProductionPublishAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const { publish } = useDocumentOperation(props.id, props.type);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ProductionPublishState>(IDLE_STATE);

  if (!SECTION_TYPES.includes(props.type)) return null;

  function close(): void {
    setOpen(false);
    setState(IDLE_STATE);
  }

  async function publishedRevision(previousRev: string | undefined): Promise<string> {
    const publishedClient = client.withConfig({ perspective: "published" });

    for (let attempt = 0; attempt < PUBLISH_POLL_ATTEMPTS; attempt += 1) {
      const rev = await publishedClient.fetch<string | null>(`*[_id == $id][0]._rev`, {
        id: props.id,
      });
      if (typeof rev === "string" && rev.length > 0 && rev !== previousRev) return rev;
      await wait(PUBLISH_POLL_INTERVAL_MS);
    }

    throw new Error("The document was not published. Check the validation errors and retry.");
  }

  async function run(): Promise<void> {
    setOpen(true);
    setState({ phase: "publishing" });

    try {
      const previousRev = props.published?._rev;
      const previousStatus = await client.fetch<DeploymentStatusRecord | null>(
        DEPLOYMENT_STATUS_QUERY,
      );
      publish.execute();
      const publishedRev = await publishedRevision(previousRev);

      if (SANITY_PUBLISH_MODE === "manual") {
        setState({ phase: "published" });
        return;
      }

      setState({ phase: "waiting" });
      const startedAt = Date.now();
      let current: DeploymentStatusRecord | null = null;

      while (Date.now() - startedAt < STATUS_WAIT_TIMEOUT_MS) {
        current = await client.fetch<DeploymentStatusRecord | null>(DEPLOYMENT_STATUS_QUERY);
        if (hasNewStatus(current, publishedRev, previousStatus)) break;
        await wait(1_000);
      }

      if (!hasNewStatus(current, publishedRev, previousStatus)) {
        setState({
          phase: "failed",
          message:
            "Published. Waiting for the deployment status. Check the webhook and retry, or open Publish status.",
        });
        return;
      }

      setState({ phase: "running", record: current });
      const result = await pollDeploymentStatus({
        timeoutMs: DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
        intervalMs: 3_000,
        onUpdate: (record) => setState({ phase: "running", record }),
        fetchStatus: () => client.fetch<DeploymentStatusRecord | null>(DEPLOYMENT_STATUS_QUERY),
      });
      setState({ phase: "finished", result });
    } catch (error) {
      setState({
        phase: "failed",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const busy =
    state.phase === "publishing" || state.phase === "waiting" || state.phase === "running";
  const publishBlocked = publish.disabled !== false;

  return {
    label: busy ? "Publishing" : "Publish",
    tone: "positive",
    disabled: publishBlocked || busy,
    onHandle: () => {
      void run();
    },
    dialog: open
      ? {
          type: "dialog",
          header: "Publish (production)",
          onClose: close,
          content: <ProductionPublishProgress state={state} />,
        }
      : false,
  };
};

ProductionPublishAction.action = "publish";

export const productionPublishAction = ProductionPublishAction;

import { useState } from "react";
import { useClient, useDocumentOperation, type DocumentActionComponent } from "sanity";
import { SANITY_API_VERSION } from "../config";
import { SECTION_TYPES } from "../sections";
import {
  DEPLOYMENT_STATUS_QUERY,
  DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
  pollDeploymentStatus,
  type DeploymentPollResult,
  type DeploymentStatusRecord,
} from "./deployment-status";
import { DeploymentStatusSummary } from "./status-summary";

type PublishState =
  | { phase: "idle" }
  | { phase: "publishing" }
  | { phase: "queued" }
  | { phase: "running"; record: DeploymentStatusRecord | null }
  | { phase: "finished"; result: DeploymentPollResult }
  | { phase: "failed"; message: string };

const IDLE_STATE: PublishState = { phase: "idle" };
const RELAY_PATH = "/api/sanity/publish";
const PUBLISH_POLL_INTERVAL_MS = 250;
const PUBLISH_POLL_ATTEMPTS = 40;

function isLocalStudio(): boolean {
  return (
    typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname)
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function PublishProgress({ state }: { state: PublishState }) {
  if (state.phase === "publishing") {
    return <p role="status">Publishing the document in the develop dataset…</p>;
  }

  if (state.phase === "queued") {
    return <p role="status">Queued for the local publish test…</p>;
  }

  if (state.phase === "running") {
    return state.record ? (
      <DeploymentStatusSummary record={state.record} />
    ) : (
      <p role="status">Starting the local publish test…</p>
    );
  }

  if (state.phase === "failed") {
    return <p role="status">{state.message}</p>;
  }

  if (state.phase === "finished") {
    return (
      <DeploymentStatusSummary record={state.result.record} timedOut={state.result.timedOut} />
    );
  }

  return <p role="status">Nothing has run yet.</p>;
}

export const DevPublishAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const { publish } = useDocumentOperation(props.id, props.type);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<PublishState>(IDLE_STATE);

  if (!SECTION_TYPES.includes(props.type) || !isLocalStudio()) return null;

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
      publish.execute();
      const publishedRev = await publishedRevision(previousRev);
      setState({ phase: "queued" });

      const response = await fetch(RELAY_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _rev: publishedRev }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? `The local relay responded with ${response.status}.`);
      }

      const result = await pollDeploymentStatus({
        timeoutMs: DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
        intervalMs: 2_000,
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
    state.phase === "publishing" || state.phase === "queued" || state.phase === "running";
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
          header: "Publish (development)",
          onClose: close,
          content: <PublishProgress state={state} />,
        }
      : false,
  };
};

DevPublishAction.action = "publish";

export const devPublishAction = DevPublishAction;

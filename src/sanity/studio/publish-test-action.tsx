import { useState } from "react";
import { useClient, type DocumentActionComponent } from "sanity";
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

type ActionState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "finished"; result: DeploymentPollResult }
  | { phase: "failed"; message: string };

const IDLE_STATE: ActionState = { phase: "idle" };

function PublishTestStatus({ state }: { state: ActionState }) {
  if (state.phase === "running") {
    return (
      <p role="status">The local relay is queued. Progress will appear here as each step runs.</p>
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

export const PublishTestAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: SANITY_API_VERSION });
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>(IDLE_STATE);

  if (!SECTION_TYPES.includes(props.type)) return null;
  if (typeof window === "undefined") return null;
  if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) return null;

  function close(): void {
    setOpen(false);
    setState(IDLE_STATE);
  }

  async function run(): Promise<void> {
    setOpen(true);
    setState({ phase: "running" });

    try {
      const response = await fetch("/api/sanity/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _rev: props.draft?._rev ?? props.published?._rev ?? "" }),
      });

      if (!response.ok) {
        throw new Error(`The local relay responded with ${response.status}.`);
      }

      const result = await pollDeploymentStatus({
        timeoutMs: DEPLOYMENT_STATUS_TEST_TIMEOUT_MS,
        intervalMs: 2_000,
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

  return {
    label: state.phase === "running" ? "Running publish test" : "Publish and test (dev)",
    tone: "primary",
    disabled: state.phase === "running",
    onHandle: () => {
      void run();
    },
    dialog: open
      ? {
          type: "dialog",
          header: "Publish and test (dev)",
          onClose: close,
          content: <PublishTestStatus state={state} />,
        }
      : false,
  };
};

export const publishTestAction = PublishTestAction;

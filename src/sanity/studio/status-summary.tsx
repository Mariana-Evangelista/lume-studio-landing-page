import { deploymentStatusLabel, type DeploymentStatusRecord } from "./deployment-status";

type DeploymentStatusSummaryProps = {
  record: DeploymentStatusRecord | null;
  timedOut?: boolean;
};

function formatTimestamp(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}

export function DeploymentStatusSummary({
  record,
  timedOut = false,
}: DeploymentStatusSummaryProps) {
  if (!record) {
    return <p role="status">No deployment run is recorded yet.</p>;
  }

  const requestedAt = formatTimestamp(record.requestedAt);
  const finishedAt = formatTimestamp(record.finishedAt);

  return (
    <section aria-label="Deployment status" aria-live="polite">
      <p>
        <strong>{deploymentStatusLabel(record.status)}</strong>
      </p>
      {record.environment ? <p>{`Environment: ${record.environment}`}</p> : null}
      {record.readyState ? <p>{`Ready state: ${record.readyState}`}</p> : null}
      {requestedAt ? <p>{`Requested: ${requestedAt}`}</p> : null}
      {finishedAt ? <p>{`Finished: ${finishedAt}`}</p> : null}
      {record.documentRev ? <p>{`Document revision: ${record.documentRev}`}</p> : null}
      {record.deployedRev ? <p>{`Deployed revision: ${record.deployedRev}`}</p> : null}
      {record.failureReason ? <p>{`Failure: ${record.failureReason}`}</p> : null}
      {timedOut ? (
        <p>Still running after the polling timeout. Open the run to follow the rest.</p>
      ) : null}
      {record.runUrl ? (
        <p>
          <a href={record.runUrl} target="_blank" rel="noopener noreferrer">
            Open the run (opens in a new tab)
          </a>
        </p>
      ) : null}
      {record.deployUrl ? (
        <p>
          <a href={record.deployUrl} target="_blank" rel="noopener noreferrer">
            Open the deployment (opens in a new tab)
          </a>
        </p>
      ) : null}
    </section>
  );
}

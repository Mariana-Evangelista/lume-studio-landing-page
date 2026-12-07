import { Badge, Card, Flex, Stack, Text } from "@sanity/ui";
import { CheckmarkCircleIcon } from "@sanity/icons/CheckmarkCircle";
import { CircleIcon } from "@sanity/icons/Circle";
import { ErrorOutlineIcon } from "@sanity/icons/ErrorOutline";
import { SyncIcon } from "@sanity/icons/Sync";
import {
  deploymentStatusLabel,
  deploymentStatusTone,
  deploymentStepLabel,
  deploymentStepTone,
  type DeploymentStepRecord,
  type DeploymentStatusRecord,
} from "./deployment-status";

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

function StepIcon({ step }: { step: DeploymentStepRecord }) {
  if (step.status === "passed") return <CheckmarkCircleIcon />;
  if (step.status === "failed") return <ErrorOutlineIcon />;
  if (step.status === "running") return <SyncIcon />;
  return <CircleIcon />;
}

function DeploymentStep({ step }: { step: DeploymentStepRecord }) {
  return (
    <Flex align="center" gap={2}>
      <StepIcon step={step} />
      <Text size={1} weight={step.status === "running" ? "semibold" : "regular"}>
        {step.label}
      </Text>
      <Badge tone={deploymentStepTone(step.status)}>{step.status}</Badge>
      {step.message ? (
        <Text size={1} muted>
          {step.message}
        </Text>
      ) : null}
    </Flex>
  );
}

export function DeploymentStatusSummary({
  record,
  timedOut = false,
}: DeploymentStatusSummaryProps) {
  if (!record) {
    return <Text size={1}>No deployment run is recorded yet.</Text>;
  }

  const requestedAt = formatTimestamp(record.requestedAt);
  const updatedAt = formatTimestamp(record.updatedAt);
  const finishedAt = formatTimestamp(record.finishedAt);
  const steps = record.steps ?? [];
  const currentStep = record.step ? deploymentStepLabel(record.step) : "";
  const tone = deploymentStatusTone(record.status);

  return (
    <Card
      tone={tone === "default" ? undefined : tone}
      padding={3}
      radius={2}
      border
      aria-label="Deployment status"
      aria-live="polite"
    >
      <Stack gap={3}>
        <Flex align="center" gap={2} wrap="wrap">
          <Badge tone={tone}>{deploymentStatusLabel(record.status)}</Badge>
          {currentStep ? (
            <Text size={1} weight="semibold">
              {steps.length > 0
                ? `Step ${Math.max(1, steps.findIndex((step) => step.id === record.step) + 1)} of ${steps.length}: ${currentStep}`
                : currentStep}
            </Text>
          ) : null}
          {record.progress !== undefined ? (
            <Text size={1} muted>
              {`${record.progress}% complete`}
            </Text>
          ) : null}
        </Flex>

        {steps.length > 0 ? (
          <Stack gap={2}>
            {steps.map((step) => (
              <DeploymentStep key={step.id} step={step} />
            ))}
          </Stack>
        ) : null}

        {record.failureReason ? (
          <Card tone={record.status === "disabled" ? "caution" : "critical"} padding={3} radius={2}>
            <Stack gap={2}>
              <Text size={1} weight="semibold">
                {record.failureReason}
              </Text>
              {record.failureCode ? (
                <Text size={1} muted>
                  {`Code: ${record.failureCode}`}
                </Text>
              ) : null}
              {record.failureDetail ? (
                <Text size={1} muted>
                  {record.failureDetail}
                </Text>
              ) : null}
            </Stack>
          </Card>
        ) : null}

        <Stack gap={1}>
          {record.environment ? (
            <Text size={1} muted>{`Environment: ${record.environment}`}</Text>
          ) : null}
          {record.mode ? <Text size={1} muted>{`Mode: ${record.mode}`}</Text> : null}
          {requestedAt ? <Text size={1} muted>{`Started: ${requestedAt}`}</Text> : null}
          {updatedAt ? <Text size={1} muted>{`Updated: ${updatedAt}`}</Text> : null}
          {finishedAt ? <Text size={1} muted>{`Finished: ${finishedAt}`}</Text> : null}
          {record.documentRev ? (
            <Text size={1} muted>{`Document revision: ${record.documentRev}`}</Text>
          ) : null}
          {record.deployedRev ? (
            <Text size={1} muted>{`Deployed revision: ${record.deployedRev}`}</Text>
          ) : null}
        </Stack>

        {timedOut ? (
          <Text size={1} muted>
            Still running after the polling timeout. Refresh status to follow the rest.
          </Text>
        ) : null}

        {record.runUrl ? (
          <Text size={1}>
            <a href={record.runUrl} target="_blank" rel="noopener noreferrer">
              Open the run (opens in a new tab)
            </a>
          </Text>
        ) : null}
        {record.deployUrl ? (
          <Text size={1}>
            <a href={record.deployUrl} target="_blank" rel="noopener noreferrer">
              Open the deployment (opens in a new tab)
            </a>
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}

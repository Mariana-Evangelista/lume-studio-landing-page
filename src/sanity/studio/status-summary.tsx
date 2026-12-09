import { Button, Card, Flex, Stack, Text } from "@sanity/ui";
import { site } from "../../config/site";
import { buildProgressView, PublishProgressCircle, type PublishPhase } from "./publish-progress";
import { type DeploymentStatusRecord } from "./deployment-status";

type DeploymentStatusSummaryProps = {
  record: DeploymentStatusRecord | null;
  timedOut?: boolean;
  phase?: PublishPhase;
  showSiteButton?: boolean;
};

function formatTimestamp(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function publicSiteUrl(): string {
  if (
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname)
  ) {
    return window.location.origin;
  }
  return new URL("/", site.url).href;
}

export function PublicSiteButton() {
  return (
    <Button
      as="a"
      href={publicSiteUrl()}
      target="_blank"
      rel="noopener noreferrer"
      text="Open site"
      aria-label="Open public site (opens in a new tab)"
      tone="positive"
      mode="ghost"
      fontSize={1}
    />
  );
}

export function DeploymentStatusSummary({
  record,
  timedOut = false,
  phase = "idle",
  showSiteButton = true,
}: DeploymentStatusSummaryProps) {
  const view = buildProgressView(record, phase, timedOut);
  const startedAt = formatTimestamp(view.startedAt);
  const finishedAt = formatTimestamp(view.finishedAt);
  const hasDetails = Boolean(view.failureCode || view.failureDetail);

  return (
    <Card
      tone={view.tone === "default" ? undefined : view.tone}
      padding={3}
      radius={2}
      border
      aria-label="Publish status"
      aria-live="polite"
    >
      <Flex align="center" gap={3} wrap="wrap">
        <PublishProgressCircle view={view} />
        <Stack gap={2}>
          <Text size={1} weight="semibold">
            {view.label}
          </Text>
          <Text size={1} muted>
            {view.summary}
          </Text>
          {startedAt ? <Text size={1} muted>{`Started: ${startedAt}`}</Text> : null}
          {finishedAt ? <Text size={1} muted>{`Finished: ${finishedAt}`}</Text> : null}
          {view.failureReason ? (
            <Text size={1} weight="semibold">
              {view.failureReason}
            </Text>
          ) : null}
          {view.showSite && showSiteButton ? (
            <Flex align="center">
              <PublicSiteButton />
            </Flex>
          ) : null}
          {timedOut ? (
            <Text size={1} muted>
              Still running after the polling timeout. Refresh status to follow the rest.
            </Text>
          ) : null}
          {hasDetails ? (
            <details className="lume-publish-details">
              <summary>Details</summary>
              <Stack gap={2} marginTop={2}>
                {view.failureCode ? (
                  <Text size={1} muted>{`Code: ${view.failureCode}`}</Text>
                ) : null}
                {view.failureDetail ? (
                  <Text size={1} muted>
                    {view.failureDetail}
                  </Text>
                ) : null}
              </Stack>
            </details>
          ) : null}
        </Stack>
      </Flex>
    </Card>
  );
}

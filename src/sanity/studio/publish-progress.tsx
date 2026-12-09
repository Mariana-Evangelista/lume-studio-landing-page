import { CheckmarkCircleIcon } from "@sanity/icons/CheckmarkCircle";
import { ErrorOutlineIcon } from "@sanity/icons/ErrorOutline";
import {
  deploymentStatusLabel,
  deploymentStatusTone,
  deploymentStepLabel,
  STEP_SUMMARIES,
  type DeploymentStatusRecord,
  type DeploymentTone,
} from "./deployment-status";

export type PublishPhase = "idle" | "publishing" | "queued" | "waiting" | "published";
export type ProgressMode =
  "idle" | "indeterminate" | "fraction" | "complete" | "failed" | "disabled";

export type ProgressView = {
  readonly mode: ProgressMode;
  readonly current: number;
  readonly total: number;
  readonly label: string;
  readonly summary: string;
  readonly tone: DeploymentTone;
  readonly startedAt?: string;
  readonly finishedAt?: string;
  readonly failureReason?: string;
  readonly failureCode?: string;
  readonly failureDetail?: string;
  readonly showSite: boolean;
  readonly timedOut: boolean;
};

export function buildProgressView(
  record: DeploymentStatusRecord | null,
  phase: PublishPhase = "idle",
  timedOut = false,
): ProgressView {
  if (phase === "publishing") {
    return {
      mode: "indeterminate",
      current: 0,
      total: 0,
      label: "Publishing",
      summary: "Publishing the document.",
      tone: "primary",
      showSite: false,
      timedOut,
    };
  }

  if (phase === "queued") {
    return {
      mode: "indeterminate",
      current: 0,
      total: 0,
      label: "Queued",
      summary: "Waiting for the deployment queue.",
      tone: "caution",
      showSite: false,
      timedOut,
    };
  }

  if (phase === "waiting") {
    return {
      mode: "indeterminate",
      current: 0,
      total: 0,
      label: "Waiting",
      summary: "Waiting for the deployment status.",
      tone: "primary",
      showSite: false,
      timedOut,
    };
  }

  if (phase === "published") {
    return {
      mode: "complete",
      current: 1,
      total: 1,
      label: "Published",
      summary: "Published. Waiting for the content PR.",
      tone: "positive",
      showSite: true,
      timedOut,
    };
  }

  if (!record) {
    return {
      mode: "idle",
      current: 0,
      total: 0,
      label: "No publish run yet",
      summary: "Publish a document to start.",
      tone: "default",
      showSite: false,
      timedOut,
    };
  }

  if (record.status === "queued" || record.status === "requested") {
    return {
      mode: "indeterminate",
      current: 0,
      total: 0,
      label: "Queued",
      summary: "Waiting for the deployment queue.",
      tone: "caution",
      startedAt: record.requestedAt || record.steps?.[0]?.startedAt || undefined,
      showSite: false,
      timedOut,
    };
  }

  const steps = record.steps ?? [];
  const stepIndex = record.step ? steps.findIndex((step) => step.id === record.step) : -1;
  const currentStep =
    stepIndex >= 0 ? steps[stepIndex] : steps.find((step) => step.status === "running");
  const completed = steps.filter(
    (step) => step.status === "passed" || step.status === "skipped",
  ).length;
  const current = stepIndex >= 0 ? stepIndex + 1 : Math.max(1, completed + 1);
  const total = steps.length;
  const label =
    currentStep?.label ??
    (record.step ? deploymentStepLabel(record.step) : deploymentStatusLabel(record.status));
  const summary = currentStep
    ? (STEP_SUMMARIES[currentStep.id] ?? "The publish run is in progress.")
    : "The publish run is in progress.";
  const startedAt = record.requestedAt || steps[0]?.startedAt || undefined;

  if (record.status === "disabled") {
    return {
      mode: "disabled",
      current,
      total,
      label: "Deployment disabled",
      summary: "Deployment is disabled. Enable DEPLOY_ENABLED to publish.",
      tone: "caution",
      startedAt,
      failureReason: record.failureReason,
      showSite: false,
      timedOut,
    };
  }

  if (record.status === "failed") {
    return {
      mode: "failed",
      current,
      total,
      label,
      summary: "The publish run failed.",
      tone: "critical",
      startedAt,
      finishedAt: record.finishedAt,
      failureReason: record.failureReason,
      failureCode: record.failureCode,
      failureDetail: record.failureDetail,
      showSite: false,
      timedOut,
    };
  }

  if (record.status === "tested" || record.status === "deployed") {
    return {
      mode: "complete",
      current: total || 1,
      total: total || 1,
      label: deploymentStatusLabel(record.status),
      summary:
        record.status === "deployed"
          ? "The public site is updated."
          : "The development checks passed.",
      tone: "positive",
      startedAt,
      finishedAt: record.finishedAt,
      showSite: true,
      timedOut,
    };
  }

  if (total <= 1) {
    return {
      mode: "indeterminate",
      current: 0,
      total,
      label,
      summary,
      tone: deploymentStatusTone(record.status),
      startedAt,
      showSite: false,
      timedOut,
    };
  }

  return {
    mode: "fraction",
    current,
    total,
    label,
    summary,
    tone: deploymentStatusTone(record.status),
    startedAt,
    showSite: false,
    timedOut,
  };
}

export function PublishProgressCircle({ view }: { view: ProgressView }) {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const progress =
    view.mode === "complete"
      ? 1
      : view.mode === "fraction" || view.mode === "failed"
        ? Math.min(1, view.current / Math.max(1, view.total))
        : 0;
  const offset = circumference * (1 - progress);

  return (
    <div
      className={`lume-publish-progress is-${view.tone} ${view.mode === "indeterminate" ? "is-spinning" : ""}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-label={view.label}
    >
      <svg className="lume-publish-progress-ring" viewBox="0 0 48 48" aria-hidden="true">
        <circle className="lume-publish-progress-track" cx="24" cy="24" r={radius} />
        <circle
          className="lume-publish-progress-value"
          cx="24"
          cy="24"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={view.mode === "indeterminate" ? circumference * 0.72 : offset}
        />
      </svg>
      {view.mode === "fraction" || view.mode === "failed" ? (
        <span className="lume-publish-progress-label">{`${view.current}/${view.total}`}</span>
      ) : null}
      {view.mode === "complete" ? (
        <CheckmarkCircleIcon className="lume-publish-progress-icon" />
      ) : null}
      {view.mode === "failed" ? <ErrorOutlineIcon className="lume-publish-progress-icon" /> : null}
    </div>
  );
}

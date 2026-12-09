export type DeploymentMode = "test" | "deploy";

export type DeploymentStepStatus = "pending" | "running" | "passed" | "failed" | "skipped";

export type DeploymentStepRecord = {
  readonly _key?: string;
  readonly id: string;
  readonly label: string;
  readonly status: DeploymentStepStatus;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly message: string;
};

export type DeploymentStatusRecord = {
  _id?: string;
  _type?: string;
  status?: string;
  environment?: string;
  mode?: DeploymentMode | "";
  step?: string;
  progress?: number;
  steps?: readonly DeploymentStepRecord[];
  documentRev?: string;
  requestedRev?: string;
  deployedRev?: string;
  deploymentId?: string;
  readyState?: string;
  requestedAt?: string;
  updatedAt?: string;
  finishedAt?: string;
  deployUrl?: string;
  runUrl?: string;
  failureReason?: string;
  failureCode?: string;
  failureDetail?: string;
};

export type DeploymentStepDefinition = {
  readonly id: string;
  readonly label: string;
};

export const TEST_PIPELINE_STEPS: readonly DeploymentStepDefinition[] = [
  { id: "content", label: "Promoting approved content" },
  { id: "media", label: "Checking media" },
  { id: "typecheck", label: "Type checking" },
  { id: "build", label: "Building" },
  { id: "e2e", label: "Running end-to-end tests" },
];

export const DEPLOY_PIPELINE_STEPS: readonly DeploymentStepDefinition[] = [
  { id: "content", label: "Promoting approved content" },
  { id: "media", label: "Checking media" },
  { id: "typecheck", label: "Type checking" },
  { id: "build", label: "Building" },
  { id: "preview", label: "Creating the staged deployment" },
  { id: "smoke", label: "Testing the staged deployment" },
  { id: "promote", label: "Promoting to production" },
  { id: "production-smoke", label: "Testing the production deployment" },
];

export const STEP_SUMMARIES: Record<string, string> = {
  content: "Applying approved Sanity content.",
  media: "Validating committed images and alt text.",
  typecheck: "Checking Astro and TypeScript.",
  build: "Building the production site.",
  e2e: "Running browser behavior tests.",
  preview: "Creating the staged production deployment.",
  smoke: "Checking the staged deployment.",
  promote: "Promoting the staged deployment.",
  "production-smoke": "Checking the production deployment.",
};

const PENDING_STATUSES = new Set(["queued", "requested", "testing", "building", "deploying"]);

export const STALE_DEPLOYMENT_RUN_MS = 15 * 60 * 1000;

const STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  requested: "Queued",
  testing: "Running tests",
  building: "Building",
  deploying: "Deploying",
  deployed: "Deployed",
  tested: "Tests passed",
  failed: "Failed",
  disabled: "Deployment disabled",
};

const STEP_LABELS: Record<string, string> = Object.fromEntries(
  [...TEST_PIPELINE_STEPS, ...DEPLOY_PIPELINE_STEPS].map((step) => [step.id, step.label]),
);

export type DeploymentTone = "default" | "primary" | "positive" | "caution" | "critical";

export function isPendingDeploymentStatus(status: string | undefined): boolean {
  return status !== undefined && PENDING_STATUSES.has(status);
}

export function isDeploymentRunActive(
  record: Pick<DeploymentStatusRecord, "status" | "updatedAt"> | null | undefined,
  now = Date.now(),
): boolean {
  if (!record || !isPendingDeploymentStatus(record.status)) return false;
  const updatedAt = record.updatedAt ? Date.parse(record.updatedAt) : Number.NaN;
  if (!Number.isFinite(updatedAt)) return false;
  return now - updatedAt < STALE_DEPLOYMENT_RUN_MS;
}

export function deploymentStatusLabel(status: string | undefined): string {
  if (!status) return "No status yet";
  return STATUS_LABELS[status] ?? status;
}

export function deploymentStepLabel(step: string | undefined): string {
  if (!step) return "";
  return STEP_LABELS[step] ?? step;
}

export function deploymentStatusTone(status: string | undefined): DeploymentTone {
  if (status === "tested" || status === "deployed") return "positive";
  if (status === "failed") return "critical";
  if (status === "disabled") return "caution";
  if (status === "queued" || status === "requested") return "caution";
  if (status && isPendingDeploymentStatus(status)) return "primary";
  return "default";
}

export function deploymentStepTone(status: DeploymentStepStatus): DeploymentTone {
  if (status === "passed") return "positive";
  if (status === "failed") return "critical";
  if (status === "running") return "primary";
  if (status === "skipped") return "default";
  return "default";
}

export function createDeploymentSteps(mode: DeploymentMode): DeploymentStepRecord[] {
  const definitions = mode === "test" ? TEST_PIPELINE_STEPS : DEPLOY_PIPELINE_STEPS;
  return definitions.map((step, index) => ({
    _key: `step-${index}`,
    id: step.id,
    label: step.label,
    status: "pending",
    startedAt: "",
    finishedAt: "",
    message: "",
  }));
}

export function updateDeploymentStep(
  steps: readonly DeploymentStepRecord[],
  stepId: string,
  status: DeploymentStepStatus,
  options: { message?: string; now?: string } = {},
): DeploymentStepRecord[] {
  const now = options.now ?? new Date().toISOString();
  return steps.map((step) => {
    if (step.id !== stepId) return step;
    return {
      ...step,
      status,
      startedAt: step.startedAt || (status === "running" ? now : ""),
      finishedAt: ["passed", "failed", "skipped"].includes(status) ? now : "",
      message: options.message ?? step.message,
    };
  });
}

export function advanceDeploymentSteps(
  steps: readonly DeploymentStepRecord[],
  status: string,
  stepId: string | undefined,
  now = new Date().toISOString(),
): DeploymentStepRecord[] {
  let next = [...steps];
  const runningStep = next.find((step) => step.status === "running")?.id;
  const targetStep = stepId ?? runningStep;

  if (status === "failed") {
    if (runningStep && targetStep && runningStep !== targetStep) {
      next = updateDeploymentStep(next, runningStep, "passed", { now });
    }
    if (targetStep) next = updateDeploymentStep(next, targetStep, "failed", { now });
    return next;
  }

  if (status === "tested" || status === "deployed") {
    return next.map((step) => ({
      ...step,
      status: "passed",
      finishedAt: step.finishedAt || now,
    }));
  }

  if (targetStep) {
    if (runningStep && runningStep !== targetStep) {
      next = updateDeploymentStep(next, runningStep, "passed", { now });
    }
    next = updateDeploymentStep(next, targetStep, "running", { now });
  }

  return next;
}

export function deploymentProgress(steps: readonly DeploymentStepRecord[]): number {
  if (steps.length === 0) return 0;
  const completed = steps.filter(
    (step) => step.status === "passed" || step.status === "skipped",
  ).length;
  return Math.round((completed / steps.length) * 100);
}

function truncateDetail(value: string): string {
  return value.length > 4000 ? value.slice(-4000) : value;
}

export function friendlyFailure(
  stepId: string,
  error: unknown,
): { reason: string; code: string; detail: string } {
  const candidate = error as { code?: string; message?: string; stdout?: string; stderr?: string };
  const detail = truncateDetail(
    [candidate?.stderr, candidate?.stdout, candidate?.message, String(error)]
      .filter((part) => typeof part === "string" && part.trim().length > 0)
      .join("\n"),
  );
  const code = candidate?.code ?? "";

  if (/EINVAL|ENOENT|spawn/i.test(`${code} ${candidate?.message ?? ""}`)) {
    return {
      reason:
        "The local publish process could not start. Run the publish test in the terminal and retry.",
      code: code || "spawn_failed",
      detail,
    };
  }

  if (stepId === "content" && /EPERM|EBUSY|EACCES/i.test(`${code} ${detail}`)) {
    return {
      reason:
        "The media promotion could not replace the committed images because a file is in use. Close any process using src/assets/sanity/overrides and retry.",
      code: code || "media_locked",
      detail,
    };
  }

  const reasons: Record<string, string> = {
    content: "Content promotion failed. Check the Sanity content and retry.",
    media: "Media validation failed. Check the image manifest and retry.",
    typecheck: "Type checking failed. Fix the reported TypeScript errors and retry.",
    build: "The production build failed. Check the build output and retry.",
    e2e: "End-to-end tests failed. Open the test report and retry.",
    preview: "The preview deployment failed. Check the deploy output and retry.",
    smoke: "The preview smoke test failed. Check the deploy output and retry.",
    promote: "Promotion to production failed. Check the deploy output and retry.",
    "production-smoke": "The production smoke test failed. Check the deploy output and retry.",
  };

  return {
    reason: reasons[stepId] ?? "The publish process failed. Check the run output and retry.",
    code: code || `${stepId}_failed`,
    detail,
  };
}

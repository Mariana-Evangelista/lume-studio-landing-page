import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  createDeploymentSteps,
  deploymentProgress,
  friendlyFailure,
  updateDeploymentStep,
  type DeploymentStepRecord,
} from "../status";
import { resolveNpmInvocation } from "./npm-command";
import { updateDeploymentStatus } from "./status";

const execFileAsync = promisify(execFile);

async function runNpm(args: readonly string[], env: Record<string, string> = {}): Promise<void> {
  const invocation = resolveNpmInvocation();
  await execFileAsync(invocation.command, [...invocation.prefixArgs, ...args], {
    cwd: process.cwd(),
    timeout: 900_000,
    maxBuffer: 20 * 1024 * 1024,
    shell: invocation.shell,
    windowsHide: true,
    env: { ...process.env, ...env },
  });
}

const COMMANDS: Record<string, readonly string[]> = {
  content: ["run", "sanity:content:pull", "--", "--force", "--strict"],
  media: ["run", "sanity:media:check"],
  typecheck: ["run", "typecheck"],
  build: ["run", "build"],
  e2e: ["exec", "--yes", "--", "playwright", "test", "tests/project/e2e"],
};

async function runStep(
  steps: DeploymentStepRecord[],
  stepId: string,
  rev: string,
): Promise<DeploymentStepRecord[]> {
  let next = updateDeploymentStep(steps, stepId, "running");
  const current = next.find((step) => step.id === stepId);
  await updateDeploymentStatus({
    status: "testing",
    rev,
    mode: "test",
    environment: "development",
    step: stepId,
    progress: deploymentProgress(next),
    steps: next,
    readyState: "testing",
  });

  try {
    await runNpm(
      COMMANDS[stepId] ?? [],
      stepId === "e2e" ? { CI: "1", PLAYWRIGHT_PREVIEW_PORT: "4322" } : {},
    );
    next = updateDeploymentStep(next, stepId, "passed");
  } catch (error) {
    const failure = friendlyFailure(stepId, error);
    next = updateDeploymentStep(next, stepId, "failed", { message: failure.detail });
    await updateDeploymentStatus({
      status: "failed",
      rev,
      mode: "test",
      environment: "development",
      step: stepId,
      progress: deploymentProgress(next),
      steps: next,
      readyState: "failed",
      failureReason: failure.reason,
      failureCode: failure.code,
      failureDetail: failure.detail,
    });
    throw new Error(failure.reason, { cause: error });
  }

  if (current) {
    await updateDeploymentStatus({
      status: "testing",
      rev,
      mode: "test",
      environment: "development",
      step: next.find((step) => step.status === "running")?.id ?? "",
      progress: deploymentProgress(next),
      steps: next,
      readyState: "testing",
    });
  }

  return next;
}

async function main(): Promise<void> {
  const rev = process.env.PUBLISH_REV ?? "";
  let steps = createDeploymentSteps("test");

  await updateDeploymentStatus({
    status: "testing",
    rev,
    mode: "test",
    environment: "development",
    step: "",
    progress: 0,
    steps,
    readyState: "testing",
    restart: !rev,
  });

  try {
    for (const stepId of ["content", "media", "typecheck", "build", "e2e"]) {
      steps = await runStep(steps, stepId, rev);
    }

    await updateDeploymentStatus({
      status: "tested",
      rev,
      mode: "test",
      environment: "development",
      step: "",
      progress: 100,
      steps,
      readyState: "tested",
    });
    console.warn("Development publish test passed.");
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});

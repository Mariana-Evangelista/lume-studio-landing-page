import { expect, test } from "@playwright/test";
import { buildDeploymentStatus } from "../../src/sanity/cli/deploy-status";
import { isRetryableFsError, withFsRetry } from "../../src/sanity/cli/manifest";
import { resolveNpmInvocation } from "../../src/sanity/cli/npm-command";
import { buildProgressView } from "../../src/sanity/studio/publish-progress";
import {
  advanceDeploymentSteps,
  createDeploymentSteps,
  deploymentProgress,
  deploymentStatusTone,
  deploymentStepTone,
  friendlyFailure,
  updateDeploymentStep,
} from "../../src/sanity/status";

test.describe("npm invocation on Windows", () => {
  test("uses the npm CLI through node when npm_execpath exists", () => {
    const invocation = resolveNpmInvocation({
      npmExecPath: "C:/npm/npm-cli.js",
      execPath: "C:/node/node.exe",
      platform: "win32",
    });

    expect(invocation).toEqual({
      command: "C:/node/node.exe",
      prefixArgs: ["C:/npm/npm-cli.js"],
      shell: false,
    });
  });

  test("falls back to npm with shell on Windows", () => {
    const invocation = resolveNpmInvocation({
      npmExecPath: "",
      execPath: "C:/node/node.exe",
      platform: "win32",
    });

    expect(invocation).toEqual({ command: "npm", prefixArgs: [], shell: true });
  });

  test("falls back to npm without shell on Unix", () => {
    const invocation = resolveNpmInvocation({
      npmExecPath: "",
      execPath: "/usr/bin/node",
      platform: "linux",
    });

    expect(invocation).toEqual({ command: "npm", prefixArgs: [], shell: false });
  });
});

test.describe("deployment steps", () => {
  test("tracks running, passed and failed steps", () => {
    let steps = createDeploymentSteps("test");
    steps = updateDeploymentStep(steps, "content", "running", {
      now: "2026-01-01T00:00:00.000Z",
    });
    steps = updateDeploymentStep(steps, "content", "passed", {
      now: "2026-01-01T00:01:00.000Z",
    });
    steps = updateDeploymentStep(steps, "build", "failed", {
      message: "build failed",
      now: "2026-01-01T00:02:00.000Z",
    });

    expect(steps[0]).toMatchObject({
      status: "passed",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:01:00.000Z",
    });
    expect(steps[3]).toMatchObject({ status: "failed", message: "build failed" });
    expect(deploymentProgress(steps)).toBe(20);
  });

  test("advances staged production steps and marks the previous step passed", () => {
    let steps = createDeploymentSteps("deploy");
    expect(steps).toHaveLength(8);

    steps = advanceDeploymentSteps(steps, "testing", "content", "2026-01-01T00:00:00.000Z");
    steps = advanceDeploymentSteps(steps, "testing", "media", "2026-01-01T00:01:00.000Z");
    steps = advanceDeploymentSteps(steps, "building", "build", "2026-01-01T00:02:00.000Z");

    expect(steps.find((step) => step.id === "content")).toMatchObject({ status: "passed" });
    expect(steps.find((step) => step.id === "media")).toMatchObject({ status: "passed" });
    expect(steps.find((step) => step.id === "build")).toMatchObject({ status: "running" });
    expect(deploymentProgress(steps)).toBe(25);
  });

  test("builds a fraction for a multi-step production run", () => {
    const steps = createDeploymentSteps("deploy");
    const view = buildProgressView({
      status: "testing",
      step: "content",
      steps,
    });

    expect(view.mode).toBe("fraction");
    expect(view.current).toBe(1);
    expect(view.total).toBe(8);
    expect(view.showSite).toBe(false);
  });

  test("keeps Started from the first status and Finished only at the end", () => {
    const requestedAt = "2026-01-01T00:00:00.000Z";
    const finishedAt = "2026-01-01T00:10:00.000Z";
    const queued = buildProgressView({
      status: "queued",
      requestedAt,
      steps: createDeploymentSteps("deploy"),
    });
    const running = buildProgressView({
      status: "testing",
      step: "media",
      requestedAt,
      steps: createDeploymentSteps("deploy"),
    });
    const complete = buildProgressView({
      status: "deployed",
      requestedAt,
      finishedAt,
      steps: createDeploymentSteps("deploy"),
    });

    expect(queued.startedAt).toBe(requestedAt);
    expect(queued.finishedAt).toBeUndefined();
    expect(running.startedAt).toBe(requestedAt);
    expect(running.finishedAt).toBeUndefined();
    expect(complete.startedAt).toBe(requestedAt);
    expect(complete.finishedAt).toBe(finishedAt);
  });

  test("builds a complete view with the public site button", () => {
    const view = buildProgressView({
      status: "deployed",
      requestedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:10:00.000Z",
      steps: createDeploymentSteps("deploy"),
    });

    expect(view.mode).toBe("complete");
    expect(view.showSite).toBe(true);
  });

  test("maps statuses to tones", () => {
    expect(deploymentStatusTone("testing")).toBe("primary");
    expect(deploymentStatusTone("tested")).toBe("positive");
    expect(deploymentStatusTone("failed")).toBe("critical");
    expect(deploymentStatusTone("disabled")).toBe("caution");
    expect(deploymentStepTone("passed")).toBe("positive");
    expect(deploymentStepTone("failed")).toBe("critical");
  });

  test("writes friendly failures with technical detail", () => {
    const result = friendlyFailure("typecheck", new Error("spawn EINVAL"));

    expect(result.reason).toContain("could not start");
    expect(result.code).toBe("spawn_failed");
    expect(result.detail).toContain("spawn EINVAL");
  });

  test("reports a locked media promotion with a friendly reason", () => {
    const error = Object.assign(
      new Error("EPERM: operation not permitted, rename '.sanity-staging' -> 'overrides'"),
      { code: "EPERM" },
    );
    const result = friendlyFailure("content", error);

    expect(result.reason).toContain("file is in use");
    expect(result.code).toBe("EPERM");
    expect(result.detail).toContain("EPERM");
  });

  test("retries transient Windows filesystem locks", async () => {
    let attempts = 0;
    const value = await withFsRetry(async () => {
      attempts += 1;
      if (attempts < 3) throw Object.assign(new Error("locked"), { code: "EPERM" });
      return "ok";
    });

    expect(value).toBe("ok");
    expect(attempts).toBe(3);
  });

  test("recognizes retryable filesystem errors only", () => {
    expect(isRetryableFsError({ code: "EPERM" })).toBe(true);
    expect(isRetryableFsError({ code: "EBUSY" })).toBe(true);
    expect(isRetryableFsError({ code: "ENOENT" })).toBe(false);
    expect(isRetryableFsError(new Error("no code"))).toBe(false);
  });

  test("builds a status document with mode, progress and steps", () => {
    const document = buildDeploymentStatus({
      status: "testing",
      rev: "rev-1",
      mode: "test",
      step: "build",
      now: "2026-01-01T00:00:00.000Z",
    });

    expect(document.mode).toBe("test");
    expect(document.step).toBe("build");
    expect(document.steps.length).toBeGreaterThan(0);
    expect(document.progress).toBe(0);
    expect(document.requestedAt).toBe("2026-01-01T00:00:00.000Z");
  });
});

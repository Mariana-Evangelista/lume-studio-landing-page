import { expect, test } from "@playwright/test";
import { buildDeploymentStatus } from "../../src/sanity/cli/deploy-status";
import { isRetryableFsError, withFsRetry } from "../../src/sanity/cli/manifest";
import { resolveNpmInvocation } from "../../src/sanity/cli/npm-command";
import {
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

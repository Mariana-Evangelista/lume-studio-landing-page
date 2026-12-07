import type { APIRoute } from "astro";
import { spawn, type ChildProcess } from "node:child_process";
import {
  createDeploymentSteps,
  friendlyFailure,
  isDeploymentRunActive,
  type DeploymentMode,
  type DeploymentStatusRecord,
} from "../../../sanity/status";
import { readDeploymentStatus, updateDeploymentStatus } from "../../../sanity/cli/status";
import { resolveNpmInvocation } from "../../../sanity/cli/npm-command";
import { falsePrerender } from "../../../sanity/preview/prerender-flag";

export const prerender = falsePrerender;

type Payload = {
  _rev?: string;
  rev?: string;
};

let testRunActive = false;

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function startTestRun(rev: string): ChildProcess {
  const invocation = resolveNpmInvocation();
  return spawn(invocation.command, [...invocation.prefixArgs, "run", "sanity:publish:test"], {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore",
    env: { ...process.env, PUBLISH_REV: rev },
    shell: invocation.shell,
    windowsHide: true,
  });
}

export function resolvePublishMode(options: {
  hostname: string;
  nodeEnv?: string;
  sanityEnv?: string;
}): "test" | "deploy" {
  const development =
    options.nodeEnv !== "production" ||
    options.sanityEnv === "development" ||
    options.hostname === "localhost" ||
    options.hostname === "127.0.0.1";
  return development ? "test" : "deploy";
}

export function isPublishAuthorized(header: string | null, secret: string | undefined): boolean {
  return Boolean(secret) && header === secret;
}

async function writeQueued(rev: string, mode: DeploymentMode, environment: string): Promise<void> {
  await updateDeploymentStatus({
    status: "queued",
    rev,
    mode,
    environment,
    step: "",
    progress: 0,
    steps: createDeploymentSteps(mode),
    readyState: "queued",
    restart: true,
  });
}

async function dispatch(rev: string): Promise<void> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token || !repository) throw new Error("GitHub dispatch credentials are missing.");
  const response = await fetch(`https://api.github.com/repos/${repository}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({
      event_type: "sanity-publish",
      client_payload: { documentRev: rev },
    }),
  });
  if (!response.ok) throw new Error(`GitHub dispatch failed: ${response.status}`);
}

export const POST: APIRoute = async ({ request, url }) => {
  const body = (await request.json().catch(() => ({}))) as Payload;
  const rev = body._rev ?? body.rev ?? "";
  if (!rev) return new Response("Missing revision", { status: 400 });

  const mode = resolvePublishMode({
    hostname: url.hostname,
    nodeEnv: process.env.NODE_ENV,
    sanityEnv: process.env.SANITY_ENV,
  });

  if (mode === "test") {
    const environment = "development";
    if (testRunActive) {
      return jsonResponse(
        { error: "A publish run is already in progress. Wait for it to finish." },
        409,
      );
    }
    testRunActive = true;

    let current: DeploymentStatusRecord | null;
    try {
      current = await readDeploymentStatus();
    } catch (error) {
      testRunActive = false;
      throw error;
    }

    if (isDeploymentRunActive(current)) {
      testRunActive = false;
      return jsonResponse(
        { error: "A publish run is already in progress. Wait for it to finish." },
        409,
      );
    }

    try {
      await writeQueued(rev, "test", environment);
    } catch (error) {
      testRunActive = false;
      throw error;
    }

    let child: ChildProcess;
    try {
      child = startTestRun(rev);
    } catch (error) {
      testRunActive = false;
      const failure = friendlyFailure("spawn", error);
      await updateDeploymentStatus({
        status: "failed",
        rev,
        mode: "test",
        environment,
        step: "",
        progress: 0,
        steps: createDeploymentSteps("test"),
        readyState: "failed",
        failureReason: failure.reason,
        failureCode: failure.code,
        failureDetail: failure.detail,
      });
      return jsonResponse({ error: failure.reason }, 500);
    }

    child.on("error", (error) => {
      testRunActive = false;
      const failure = friendlyFailure("spawn", error);
      void updateDeploymentStatus({
        status: "failed",
        rev,
        mode: "test",
        environment,
        step: "",
        progress: 0,
        steps: createDeploymentSteps("test"),
        readyState: "failed",
        failureReason: failure.reason,
        failureCode: failure.code,
        failureDetail: failure.detail,
      });
    });
    child.on("exit", () => {
      testRunActive = false;
    });
    child.unref();

    return jsonResponse({ mode: "test", rev }, 202);
  }

  const secret = process.env.SANITY_PUBLISH_SECRET;
  if (!isPublishAuthorized(request.headers.get("x-sanity-publish-secret"), secret)) {
    return new Response(null, { status: 401 });
  }

  const environment = process.env.SANITY_ENV ?? "production";
  await writeQueued(rev, "deploy", environment);
  try {
    await dispatch(rev);
  } catch (error) {
    const failure = friendlyFailure("deploy", error);
    await updateDeploymentStatus({
      status: "failed",
      rev,
      mode: "deploy",
      environment,
      step: "",
      progress: 0,
      steps: createDeploymentSteps("deploy"),
      readyState: "failed",
      failureReason:
        "The production pipeline could not be queued. Check the GitHub dispatch configuration and retry.",
      failureCode: "dispatch_failed",
      failureDetail: failure.detail || String(error),
    });
    return new Response(null, { status: 502 });
  }

  return new Response(JSON.stringify({ mode: "deploy", rev }), {
    status: 202,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};

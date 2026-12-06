import type { APIRoute } from "astro";
import { spawn } from "node:child_process";
import { writeClient } from "../../../sanity/cli/client";
import { falsePrerender } from "../../../sanity/preview/prerender-flag";

export const prerender = falsePrerender;

type Payload = {
  _rev?: string;
  rev?: string;
};

async function writeStatus(status: string, rev: string, reason = ""): Promise<void> {
  const now = new Date().toISOString();
  await writeClient().createOrReplace({
    _id: "deploymentStatus",
    _type: "deploymentStatus",
    environment: process.env.SANITY_ENV ?? "production",
    status,
    documentRev: rev,
    requestedRev: rev,
    deployedRev: "",
    deploymentId: "",
    readyState: status,
    requestedAt: now,
    finishedAt: now,
    deployUrl: "",
    runUrl: "",
    failureReason: reason,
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

  const development =
    process.env.NODE_ENV !== "production" ||
    process.env.SANITY_ENV === "development" ||
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1";

  if (development) {
    await writeStatus("testing", rev);
    const child = spawn("npm", ["run", "sanity:publish:test"], {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      env: { ...process.env, PUBLISH_REV: rev },
      shell: process.platform === "win32",
    });
    child.unref();
    return new Response(JSON.stringify({ mode: "test", rev }), {
      status: 202,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  const secret = process.env.SANITY_PUBLISH_SECRET;
  if (!secret || request.headers.get("x-sanity-publish-secret") !== secret) {
    return new Response(null, { status: 401 });
  }

  await writeStatus("queued", rev);
  try {
    await dispatch(rev);
  } catch (error) {
    await writeStatus("failed", rev, error instanceof Error ? error.message : String(error));
    return new Response(null, { status: 502 });
  }

  return new Response(JSON.stringify({ mode: "deploy", rev }), {
    status: 202,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};

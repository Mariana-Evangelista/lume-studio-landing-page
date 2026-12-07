import type { APIRoute } from "astro";
import { getSanityReadClient } from "../../sanity/client";
import { SECTION_TYPES } from "../../sanity/sections";
import { falsePrerender } from "../../sanity/preview/prerender-flag";
import { PREVIEW_COOKIE_NAME } from "../../sanity/preview/cookie";
import { isPreviewRequestAllowed } from "../../sanity/preview/host";
import { getPreviewSecret } from "../../sanity/preview/secret";
import { verifyPreviewSession } from "../../sanity/preview/session";

export const prerender = falsePrerender;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
} as const;

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json", ...NO_STORE_HEADERS },
  });
}

export const GET: APIRoute = async ({ cookies, request }) => {
  const secret = getPreviewSecret();
  const token = cookies.get(PREVIEW_COOKIE_NAME)?.value;
  if (!isPreviewRequestAllowed(request.url) || !verifyPreviewSession(token, secret)) {
    return new Response(null, { status: 404, headers: NO_STORE_HEADERS });
  }

  const client = getSanityReadClient();
  if (!client) return json({ drafts: [] });

  const documents = await client
    .withConfig({ perspective: "raw" })
    .fetch<Array<{ _id?: unknown }>>('*[_id in path("drafts.**") && _type in $types]{_id}', {
      types: SECTION_TYPES,
    });

  return json({
    drafts: documents
      .map((document) => document._id)
      .filter((id): id is string => typeof id === "string"),
  });
};

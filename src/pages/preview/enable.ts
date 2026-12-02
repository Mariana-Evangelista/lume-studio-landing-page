import type { APIRoute } from "astro";
import { buildPreviewCookie } from "../../sanity/preview/cookie";
import { isPreviewRequestAllowed } from "../../sanity/preview/host";
import { resolvePreviewPathname } from "../../sanity/preview/path";
import { getPreviewSecret, isPreviewSecretMatch } from "../../sanity/preview/secret";
import { createPreviewSession } from "../../sanity/preview/session";

export const prerender = false;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
} as const;

function notFound(): Response {
  return new Response(null, { status: 404, headers: NO_STORE_HEADERS });
}

export const GET: APIRoute = ({ request }) => {
  const previewSecret = getPreviewSecret();
  const url = new URL(request.url);
  const target = resolvePreviewPathname(url.searchParams.get("sanity-preview-pathname"));
  const candidate = url.searchParams.get("sanity-preview-secret");

  const isAllowed =
    previewSecret !== null &&
    target !== null &&
    isPreviewRequestAllowed(request.url) &&
    isPreviewSecretMatch(candidate, previewSecret);

  if (!isAllowed || target === null || previewSecret === null) return notFound();

  return new Response(null, {
    status: 302,
    headers: {
      ...NO_STORE_HEADERS,
      Location: target,
      "Set-Cookie": buildPreviewCookie(createPreviewSession(previewSecret)),
    },
  });
};

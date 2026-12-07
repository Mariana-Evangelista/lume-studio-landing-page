import type { APIRoute } from "astro";
import { getMediaSlot } from "../../../images/registry";
import { getSanityReadClient } from "../../../sanity/client";
import { SANITY_DATASET, SANITY_PROJECT_ID } from "../../../sanity/config";
import { imageUrl, readImageRef } from "../../../sanity/cli/media-url";
import { falsePrerender } from "../../../sanity/preview/prerender-flag";
import { previewImageRef } from "../../../sanity/preview/media-ref";
import { PREVIEW_COOKIE_NAME } from "../../../sanity/preview/cookie";
import {
  PREVIEW_PERSPECTIVE_COOKIE,
  resolvePreviewPerspective,
} from "../../../sanity/preview/perspective";
import { isPreviewRequestAllowed } from "../../../sanity/preview/host";
import { getPreviewSecret } from "../../../sanity/preview/secret";
import { verifyPreviewSession } from "../../../sanity/preview/session";

export const prerender = falsePrerender;

export const GET: APIRoute = async ({ cookies, params, request }) => {
  const secret = getPreviewSecret();
  const token = cookies.get(PREVIEW_COOKIE_NAME)?.value;
  if (!isPreviewRequestAllowed(request.url) || !verifyPreviewSession(token, secret)) {
    return new Response(null, { status: 404 });
  }

  const slot = getMediaSlot(decodeURIComponent(params.slot ?? ""));
  if (!slot) return new Response(null, { status: 404 });

  const url = new URL(request.url);
  const requestedRef = url.searchParams.get("v");
  const requestedRevision = url.searchParams.get("r");
  const perspective = resolvePreviewPerspective(cookies.get(PREVIEW_PERSPECTIVE_COOKIE)?.value);

  let documentRef: string | undefined;
  let documentRevision: string | undefined;
  const client = getSanityReadClient();
  if (client) {
    const section = await client
      .withConfig({ perspective })
      .fetch<Record<string, unknown> | null>(`*[_id == $id][0]`, {
        id: `${slot.pageId}.${slot.sectionId}`,
      });
    if (section) {
      documentRef = readImageRef(section, slot.fieldName)?.ref;
      documentRevision = typeof section._rev === "string" ? section._rev : undefined;
    }
  }

  const ref = previewImageRef(requestedRef, requestedRevision, documentRef, documentRevision);
  if (!ref) return new Response(null, { status: 404 });

  const image = imageUrl(ref, SANITY_PROJECT_ID, SANITY_DATASET, slot.displayWidth * 2);
  const response = await fetch(image);
  if (!response.ok) return new Response(null, { status: 404 });

  return new Response(response.body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
};

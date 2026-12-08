import type { SanityClient } from "@sanity/client";
import { validatePreviewUrl } from "@sanity/preview-url-secret";
import type { APIRoute } from "astro";
import { getSanityReadClient } from "../../sanity/client";
import { buildPreviewCookie } from "../../sanity/preview/cookie";
import { isPreviewRequestAllowed } from "../../sanity/preview/host";
import { resolvePreviewPathname, resolveStudioPreviewPath } from "../../sanity/preview/path";
import { getPreviewSecret, isPreviewSecretMatch } from "../../sanity/preview/secret";
import { createPreviewSession } from "../../sanity/preview/session";

export const prerender = false;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
} as const;

type StudioPreviewValidation = {
  isValid: boolean;
  redirectTo?: string;
};

export type PreviewEnableDependencies = {
  client?: SanityClient | null;
  sessionSecret?: string | null;
  validateStudioUrl?: (url: string) => Promise<StudioPreviewValidation>;
};

function notFound(): Response {
  return new Response(null, { status: 404, headers: NO_STORE_HEADERS });
}

export async function handlePreviewEnable(
  request: Request,
  dependencies: PreviewEnableDependencies = {},
): Promise<Response> {
  const url = new URL(request.url);
  const allowStaticSecret = isPreviewRequestAllowed(request.url);
  const sessionSecret =
    dependencies.sessionSecret === undefined ? getPreviewSecret() : dependencies.sessionSecret;
  const candidate = url.searchParams.get("sanity-preview-secret");
  const staticTarget = resolvePreviewPathname(url.searchParams.get("sanity-preview-pathname"));
  const staticSecretMatched =
    sessionSecret !== null && isPreviewSecretMatch(candidate, sessionSecret);
  let target: string | null = null;

  if (allowStaticSecret) {
    if (staticSecretMatched && staticTarget !== null) {
      target = staticTarget;
    }
  } else if (staticSecretMatched) {
    return notFound();
  }

  if (target === null) {
    const client = dependencies.client === undefined ? getSanityReadClient() : dependencies.client;
    const validate =
      dependencies.validateStudioUrl ??
      (client ? (value: string) => validatePreviewUrl(client, value) : undefined);

    if (!validate) return notFound();

    const result = await validate(request.url);
    if (!result.isValid) return notFound();
    target = resolveStudioPreviewPath(result.redirectTo ?? "/");
    if (target === null) return notFound();
  }

  if (sessionSecret === null || target === null) return notFound();

  return new Response(null, {
    status: 302,
    headers: {
      ...NO_STORE_HEADERS,
      Location: target,
      "Set-Cookie": buildPreviewCookie(
        createPreviewSession(sessionSecret),
        url.protocol === "https:",
      ),
    },
  });
}

export const GET: APIRoute = ({ request }) => handlePreviewEnable(request);

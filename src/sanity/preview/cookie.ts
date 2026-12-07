import { SANITY_PREVIEW_PATH } from "../config";
import { PREVIEW_SESSION_TTL_MS } from "./session";

export const PREVIEW_COOKIE_NAME = "sanity-preview";

export function buildPreviewCookie(token: string, secure = true): string {
  const maxAge = Math.floor(PREVIEW_SESSION_TTL_MS / 1000);
  return [
    `${PREVIEW_COOKIE_NAME}=${encodeURIComponent(token)}`,
    `Path=${SANITY_PREVIEW_PATH}`,
    `Max-Age=${maxAge}`,
    "HttpOnly",
    ...(secure ? ["Secure"] : []),
    "SameSite=Lax",
  ].join("; ");
}

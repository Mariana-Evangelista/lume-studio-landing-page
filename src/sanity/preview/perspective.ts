export const PREVIEW_PERSPECTIVE_COOKIE = "sanity-preview-perspective";
export const PREVIEW_PERSPECTIVE_MAX_AGE_SECONDS = 60 * 60;

export type PreviewPerspective = "drafts" | "published";

export function resolvePreviewPerspective(value: unknown): PreviewPerspective {
  return value === "published" ? "published" : "drafts";
}

export function writePreviewPerspectiveCookie(perspective: PreviewPerspective): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${PREVIEW_PERSPECTIVE_COOKIE}=${perspective}; Path=/preview; Max-Age=${PREVIEW_PERSPECTIVE_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
}

import { parseImageRef } from "../cli/media-url";

export function isImageRef(value: string | null | undefined): value is string {
  if (!value) return false;

  try {
    parseImageRef(value);
    return true;
  } catch {
    return false;
  }
}

export function previewImageRef(
  requestedRef: string | null | undefined,
  requestedRevision: string | null | undefined,
  documentRef: string | undefined,
  documentRevision: string | undefined,
): string | undefined {
  const requestedIsCurrent =
    isImageRef(requestedRef) &&
    typeof requestedRevision === "string" &&
    requestedRevision.length > 0 &&
    requestedRevision === documentRevision;

  if (requestedIsCurrent) return requestedRef;

  return documentRef ?? (isImageRef(requestedRef) ? requestedRef : undefined);
}

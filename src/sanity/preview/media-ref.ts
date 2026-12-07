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
  documentRef: string | undefined,
): string | undefined {
  if (isImageRef(requestedRef)) return requestedRef;
  return documentRef;
}

export function previewMediaSrc(slotId: string, ref: string): string {
  return `/preview/media/${encodeURIComponent(slotId)}?v=${encodeURIComponent(ref)}`;
}

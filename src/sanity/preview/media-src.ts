export function previewMediaSrc(slotId: string, ref: string, revision?: string): string {
  const base = `/preview/media/${encodeURIComponent(slotId)}?v=${encodeURIComponent(ref)}`;

  return revision ? `${base}&r=${encodeURIComponent(revision)}` : base;
}

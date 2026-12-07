import type { ImageMetadata } from "astro";

export function withDevImageRevision(
  source: ImageMetadata,
  rev: string | undefined,
  dev: boolean,
): ImageMetadata {
  if (!dev || !rev) return source;

  const separator = source.src.includes("?") ? "&" : "?";

  return { ...source, src: `${source.src}${separator}v=${encodeURIComponent(rev)}` };
}

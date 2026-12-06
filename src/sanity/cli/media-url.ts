export type ImageRef = {
  readonly ref: string;
  readonly alt: string;
};

export function readImageRef(
  document: Record<string, unknown>,
  field: string,
): ImageRef | undefined {
  const [section, name] = field.split(".");
  const sectionValue = document[section];
  if (!sectionValue || typeof sectionValue !== "object") return undefined;
  const media = (sectionValue as Record<string, unknown>)[name];
  if (!media || typeof media !== "object") return undefined;
  const value = media as { image?: { asset?: { _ref?: unknown } }; alt?: unknown };
  const ref = value.image?.asset?._ref;
  if (typeof ref !== "string" || ref.length === 0) return undefined;
  return { ref, alt: typeof value.alt === "string" ? value.alt : "" };
}

export function parseImageRef(ref: string): {
  hash: string;
  width: number;
  height: number;
  format: string;
} {
  const match = /^image-([a-z0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/i.exec(ref);
  if (!match) throw new Error(`Unsupported image reference: ${ref}`);
  return {
    hash: match[1]!,
    width: Number(match[2]),
    height: Number(match[3]),
    format: match[4]!,
  };
}

export function imageUrl(ref: string, projectId: string, dataset: string, width: number): string {
  const { hash, width: sourceWidth, height: sourceHeight, format } = parseImageRef(ref);
  const target = Math.min(Math.round(width), sourceWidth);
  const protocol = "https:";
  const separator = "/".repeat(2);
  return `${protocol}${separator}cdn.sanity.io/images/${projectId}/${dataset}/${hash}-${sourceWidth}x${sourceHeight}.${format}?w=${target}&fit=max&fm=webp&q=82`;
}

export function imageDimensions(ref: string): { width: number; height: number } {
  const { width, height } = parseImageRef(ref);
  return { width, height };
}

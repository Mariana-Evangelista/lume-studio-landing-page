import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";

export type ImageComparison = {
  width: number;
  height: number;
  diffRatio: number;
  heightDeltaRatio: number;
  diff: Buffer;
  resized: boolean;
};

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

async function padToHeight(buffer: Buffer, width: number, height: number): Promise<Buffer> {
  const metadata = await sharp(buffer).metadata();
  if (metadata.width !== width) {
    throw new Error(`Expected image width ${width}, received ${metadata.width ?? 0}.`);
  }
  if ((metadata.height ?? 0) === height) return buffer;

  return sharp(buffer)
    .extend({
      top: 0,
      bottom: Math.max(0, height - (metadata.height ?? 0)),
      left: 0,
      right: 0,
      background: WHITE,
    })
    .png()
    .toBuffer();
}

/**
 * Compares two PNG screenshots at the reference width, aligned to the top.
 *
 * Width differences are scaled proportionally; height differences are padded
 * with white instead of stretching the content, so a taller or shorter section
 * is reported as a real mismatch instead of a distorted image.
 */
export async function comparePngImages(
  reference: Buffer,
  actual: Buffer,
  options: { threshold?: number } = {},
): Promise<ImageComparison> {
  const referenceImage = PNG.sync.read(reference);
  const actualMetadata = await sharp(actual).metadata();
  const actualWidth = actualMetadata.width ?? 0;
  const actualHeight = actualMetadata.height ?? 0;
  const resized = actualWidth !== referenceImage.width || actualHeight !== referenceImage.height;

  const widthAdjusted =
    actualWidth === referenceImage.width
      ? actual
      : await sharp(actual).resize({ width: referenceImage.width }).png().toBuffer();
  const widthAdjustedMetadata = await sharp(widthAdjusted).metadata();
  const preparedActualHeight = widthAdjustedMetadata.height ?? 0;
  const targetHeight = Math.max(referenceImage.height, preparedActualHeight);
  const heightDeltaRatio =
    referenceImage.height === 0
      ? 0
      : Math.abs(referenceImage.height - preparedActualHeight) / referenceImage.height;

  const preparedReference = await padToHeight(reference, referenceImage.width, targetHeight);
  const preparedActual = await padToHeight(widthAdjusted, referenceImage.width, targetHeight);
  const referenceImagePadded = PNG.sync.read(preparedReference);
  const actualImage = PNG.sync.read(preparedActual);
  const diff = new PNG({
    width: referenceImage.width,
    height: targetHeight,
  });

  const diffPixels = pixelmatch(
    referenceImagePadded.data,
    actualImage.data,
    diff.data,
    referenceImage.width,
    targetHeight,
    { threshold: options.threshold ?? 0.1 },
  );

  return {
    width: referenceImage.width,
    height: targetHeight,
    diffRatio: diffPixels / (referenceImage.width * targetHeight),
    heightDeltaRatio,
    diff: PNG.sync.write(diff),
    resized,
  };
}

export function isUsableReference(width?: number, height?: number): boolean {
  return Boolean(width && height && width >= 8 && height >= 8);
}

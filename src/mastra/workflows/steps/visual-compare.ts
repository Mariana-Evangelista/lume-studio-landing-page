import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";

export type ImageComparison = {
  width: number;
  height: number;
  diffRatio: number;
  diff: Buffer;
  resized: boolean;
};

/**
 * Compares two PNG screenshots at the reference dimensions.
 *
 * When dimensions differ the actual image is scaled with `fit: "contain"` so a
 * mismatched viewport cannot hide layout drift behind the `fill` distortion the
 * legacy gate used.
 */
export async function comparePngImages(
  reference: Buffer,
  actual: Buffer,
  options: { threshold?: number } = {},
): Promise<ImageComparison> {
  const referenceImage = PNG.sync.read(reference);
  const actualMetadata = await sharp(actual).metadata();
  const resized =
    actualMetadata.width !== referenceImage.width ||
    actualMetadata.height !== referenceImage.height;

  const preparedActual = resized
    ? await sharp(actual)
        .resize({
          width: referenceImage.width,
          height: referenceImage.height,
          fit: "contain",
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .png()
        .toBuffer()
    : actual;
  const actualImage = PNG.sync.read(preparedActual);
  const diff = new PNG({
    width: referenceImage.width,
    height: referenceImage.height,
  });

  const diffPixels = pixelmatch(
    referenceImage.data,
    actualImage.data,
    diff.data,
    referenceImage.width,
    referenceImage.height,
    { threshold: options.threshold ?? 0.1 },
  );

  return {
    width: referenceImage.width,
    height: referenceImage.height,
    diffRatio: diffPixels / (referenceImage.width * referenceImage.height),
    diff: PNG.sync.write(diff),
    resized,
  };
}

export function isUsableReference(width?: number, height?: number): boolean {
  return Boolean(width && height && width >= 8 && height >= 8);
}

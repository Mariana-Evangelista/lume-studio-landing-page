import type { ImageMetadata } from "astro";
import type { AboutClassesCopy } from "../../../../static-data/types";
import smallGroupImage from "../../../../assets/about-classes/class-small-group.webp";
import privateSessionImage from "../../../../assets/about-classes/class-private.webp";
import introTrialImage from "../../../../assets/about-classes/class-trial.webp";

export type ClassFormat = {
  readonly title: string;
  readonly description: string;
  readonly image: ImageMetadata;
  readonly alt: string;
  readonly reversed: boolean;
};

type ClassMedia = Pick<ClassFormat, "image" | "reversed"> & {
  readonly altIndex: number;
};

const classMedia: readonly ClassMedia[] = [
  {
    image: smallGroupImage,
    altIndex: 0,
    reversed: false,
  },
  {
    image: privateSessionImage,
    altIndex: 1,
    reversed: true,
  },
  {
    image: introTrialImage,
    altIndex: 2,
    reversed: false,
  },
];

function resolveFormatTitles(copy: AboutClassesCopy): readonly string[] {
  const reserved = new Set(
    [copy.eyebrow, copy.headline, copy.body, ...copy.paragraphs].map((value) => value.trim()),
  );

  return copy.texts
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && !reserved.has(value));
}

export function resolveClassFormats(copy: AboutClassesCopy): readonly ClassFormat[] {
  const titles = resolveFormatTitles(copy);

  return classMedia.map((media, index) => ({
    image: media.image,
    alt: copy.mediaAlt[media.altIndex] ?? "",
    reversed: media.reversed,
    title: titles[index] ?? "",
    description: copy.paragraphs[index] ?? "",
  }));
}

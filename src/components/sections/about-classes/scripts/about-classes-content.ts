import type { ImageMetadata } from "astro";
import type { AboutClassesCopy } from "../../../../static-data/types";
import smallGroupImage from "../../../../assets/about-classes/class-small-group.jpg";
import privateSessionImage from "../../../../assets/about-classes/class-private.jpg";
import introTrialImage from "../../../../assets/about-classes/class-trial.jpg";

export type ClassFormat = {
  readonly title: string;
  readonly description: string;
  readonly image: ImageMetadata;
  readonly alt: string;
  readonly reversed: boolean;
};

type ClassMedia = Pick<ClassFormat, "image" | "alt" | "reversed">;

const classMedia: readonly ClassMedia[] = [
  {
    image: smallGroupImage,
    alt: "A small group class practising on mats with an instructor nearby.",
    reversed: false,
  },
  {
    image: privateSessionImage,
    alt: "A one-to-one Pilates session in the studio.",
    reversed: true,
  },
  {
    image: introTrialImage,
    alt: "A first class at Lume Studio.",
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
    ...media,
    title: titles[index] ?? "",
    description: copy.paragraphs[index] ?? "",
  }));
}

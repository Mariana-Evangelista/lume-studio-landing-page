import type { ImageMetadata } from "astro";
import type { AboutClassesCopy } from "../../../../static-data/types";
import smallGroupImage from "../../../../assets/sanity/defaults/index/about-classes/class-small-group.webp";
import privateSessionImage from "../../../../assets/sanity/defaults/index/about-classes/class-private.webp";
import introTrialImage from "../../../../assets/sanity/defaults/index/about-classes/class-trial.webp";

export type ClassMediaSide = "start" | "end";

export type ClassFormat = {
  readonly title: string;
  readonly description: string;
  readonly image: ImageMetadata;
  readonly alt: string;
  readonly slot: string;
  readonly mediaSide: ClassMediaSide;
};

type ClassMedia = Pick<ClassFormat, "image" | "mediaSide" | "slot"> & {
  readonly altIndex: number;
};

const classMedia: readonly ClassMedia[] = [
  {
    image: smallGroupImage,
    altIndex: 0,
    mediaSide: "end",
    slot: "aboutClasses.smallGroup",
  },
  {
    image: privateSessionImage,
    altIndex: 1,
    mediaSide: "start",
    slot: "aboutClasses.private",
  },
  {
    image: introTrialImage,
    altIndex: 2,
    mediaSide: "end",
    slot: "aboutClasses.trial",
  },
];

export function resolveClassFormats(copy: AboutClassesCopy): readonly ClassFormat[] {
  return classMedia.map((media, index) => ({
    image: media.image,
    alt: copy.mediaAlt[media.altIndex] ?? "",
    mediaSide: media.mediaSide,
    slot: media.slot,
    title: copy.formats[index]?.title ?? "",
    description: copy.formats[index]?.description ?? "",
  }));
}

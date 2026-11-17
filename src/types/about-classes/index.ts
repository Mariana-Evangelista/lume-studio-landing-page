import type { ImageMetadata } from "astro";

/** Copy for one class format, resolved from the PageSpec. */
export interface ClassCardContent {
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly cta: string;
  readonly imageAlt: string;
}

/** Copy rendered by the about classes section. */
export interface AboutClassesContent {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly classCards: readonly ClassCardContent[];
}

/** One rendered card: copy plus its reserved anchor, image and pricing destination. */
export interface ClassCardView extends ClassCardContent {
  readonly id: string;
  readonly image: ImageMetadata;
  readonly href: string;
}

/** Props for a single class card. */
export interface ClassCardProps {
  readonly card: ClassCardView;
}

/** Props for the card photograph. */
export interface ClassCardMediaProps {
  readonly image: ImageMetadata;
  readonly alt: string;
}

import type { ImageMetadata } from "astro";

/** Copy for one instructor profile, resolved from the PageSpec. */
export interface InstructorContent {
  readonly name: string;
  readonly role: string;
  readonly bio: string;
  readonly imageAlt: string;
}

/** Copy rendered by the about instructors section. */
export interface AboutInstructorsContent {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly instructors: readonly InstructorContent[];
}

/** One rendered profile: PageSpec copy plus the portrait bound to that identity. */
export interface InstructorView extends InstructorContent {
  readonly image: ImageMetadata;
}

/** Props for a single instructor card. */
export interface InstructorCardProps {
  readonly instructor: InstructorView;
}

/** Props for an instructor portrait. */
export interface InstructorPortraitProps {
  readonly image: ImageMetadata;
  readonly alt: string;
}

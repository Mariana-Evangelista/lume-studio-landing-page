import { indexPageCopy } from "../static-data";

export const ALT_MAX_LENGTH = 160;

export type MediaKind = "image" | "video";

export type MediaSlot = {
  readonly id: string;
  readonly field: string;
  readonly sourcePath: string;
  readonly alt: string;
  readonly decorative?: boolean;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly kind: MediaKind;
};

export const mediaRegistry: readonly MediaSlot[] = [
  {
    id: "hero.poster",
    field: "hero.poster",
    sourcePath: "src/assets/hero/fallback-poster.webp",
    alt: "",
    decorative: true,
    displayWidth: 1600,
    displayHeight: 900,
    kind: "image",
  },
  {
    id: "hero.still",
    field: "hero.still",
    sourcePath: "src/assets/hero/film-still.webp",
    alt: "",
    decorative: true,
    displayWidth: 1600,
    displayHeight: 900,
    kind: "image",
  },
  {
    id: "aboutIntroduction.studio",
    field: "aboutIntroduction.studio",
    sourcePath: "src/assets/about-introduction/studio-structure.webp",
    alt: indexPageCopy.aboutIntroduction.mediaAlt[0] ?? "",
    displayWidth: 1600,
    displayHeight: 762,
    kind: "image",
  },
  {
    id: "aboutClasses.smallGroup",
    field: "aboutClasses.smallGroup",
    sourcePath: "src/assets/about-classes/class-small-group.webp",
    alt: indexPageCopy.aboutClasses.mediaAlt[0] ?? "",
    displayWidth: 1200,
    displayHeight: 900,
    kind: "image",
  },
  {
    id: "aboutClasses.private",
    field: "aboutClasses.private",
    sourcePath: "src/assets/about-classes/class-private.webp",
    alt: indexPageCopy.aboutClasses.mediaAlt[1] ?? "",
    displayWidth: 1200,
    displayHeight: 900,
    kind: "image",
  },
  {
    id: "aboutClasses.trial",
    field: "aboutClasses.trial",
    sourcePath: "src/assets/about-classes/class-trial.webp",
    alt: indexPageCopy.aboutClasses.mediaAlt[2] ?? "",
    displayWidth: 1200,
    displayHeight: 900,
    kind: "image",
  },
  {
    id: "aboutInstructors.founder",
    field: "aboutInstructors.founder",
    sourcePath: "src/assets/about-instructors/instructor-founder.webp",
    alt: indexPageCopy.aboutInstructors.mediaAlt[0] ?? "",
    displayWidth: 1000,
    displayHeight: 1200,
    kind: "image",
  },
  {
    id: "aboutInstructors.senior",
    field: "aboutInstructors.senior",
    sourcePath: "src/assets/about-instructors/instructor-senior.webp",
    alt: indexPageCopy.aboutInstructors.mediaAlt[1] ?? "",
    displayWidth: 1000,
    displayHeight: 1200,
    kind: "image",
  },
];

export function getMediaSlot(id: string): MediaSlot | undefined {
  return mediaRegistry.find((slot) => slot.id === id);
}

export function getMediaSlotByField(field: string): MediaSlot | undefined {
  return mediaRegistry.find((slot) => slot.field === field);
}

export function isDecorativeSlot(slot: MediaSlot): boolean {
  return slot.decorative === true;
}

export function isValidAlt(slot: MediaSlot, alt: string): boolean {
  if (isDecorativeSlot(slot)) return alt === "";
  return alt.trim().length > 0 && alt.length <= ALT_MAX_LENGTH && !alt.includes("<") && !alt.includes(">");
}

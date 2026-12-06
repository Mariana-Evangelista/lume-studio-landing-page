import type { ImageMetadata } from "astro";
import type { AboutInstructorsCopy } from "../../../../static-data/types";
import founderPortrait from "../../../../assets/sanity/defaults/index/about-instructors/instructor-founder.webp";
import seniorPortrait from "../../../../assets/sanity/defaults/index/about-instructors/instructor-senior.webp";

type InstructorPosition = "founder" | "senior";

export type InstructorProfile = {
  readonly position: InstructorPosition;
  readonly name: string;
  readonly role: string;
  readonly description: string;
  readonly image: ImageMetadata;
  readonly alt: string;
  readonly slot: string;
};

type InstructorMedia = Pick<InstructorProfile, "position" | "image" | "slot">;

const instructorMedia: readonly InstructorMedia[] = [
  {
    position: "founder",
    image: founderPortrait,
    slot: "aboutInstructors.founder",
  },
  {
    position: "senior",
    image: seniorPortrait,
    slot: "aboutInstructors.senior",
  },
];

function resolveInstructorNames(copy: AboutInstructorsCopy): readonly string[] {
  const reserved = new Set(
    [copy.headline, copy.body, ...copy.paragraphs].map((value) => value.trim()),
  );

  return copy.texts
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && !reserved.has(value));
}

export function resolveInstructorProfiles(
  copy: AboutInstructorsCopy,
): readonly InstructorProfile[] {
  const names = resolveInstructorNames(copy);

  return instructorMedia.map((media, index) => ({
    ...media,
    name: names[index] ?? "",
    role: copy.paragraphs[index * 2] ?? "",
    description: copy.paragraphs[index * 2 + 1] ?? "",
    alt: copy.mediaAlt[index] ?? "",
  }));
}

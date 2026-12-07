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

export function resolveInstructorProfiles(
  copy: AboutInstructorsCopy,
): readonly InstructorProfile[] {
  return instructorMedia.map((media, index) => ({
    ...media,
    name: copy.instructors[index]?.name ?? "",
    role: copy.instructors[index]?.role ?? "",
    description: copy.instructors[index]?.description ?? "",
    alt: copy.mediaAlt[index] ?? "",
  }));
}

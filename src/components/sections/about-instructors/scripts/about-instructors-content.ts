import type { ImageMetadata } from "astro";
import type { AboutInstructorsCopy } from "../../../../static-data/types";
import founderPortrait from "../../../../assets/about-instructors/instructor-founder.jpg";
import seniorPortrait from "../../../../assets/about-instructors/instructor-senior.jpg";

export type InstructorPosition = "founder" | "senior";

export type InstructorProfile = {
  readonly position: InstructorPosition;
  readonly name: string;
  readonly role: string;
  readonly description: string;
  readonly image: ImageMetadata;
  readonly alt: string;
};

type InstructorMedia = Pick<InstructorProfile, "position" | "image">;

const instructorMedia: readonly InstructorMedia[] = [
  {
    position: "founder",
    image: founderPortrait,
  },
  {
    position: "senior",
    image: seniorPortrait,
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

function createAltText(name: string, role: string): string {
  return `Portrait of ${name}, ${role.toLowerCase()}.`;
}

export function resolveInstructorProfiles(
  copy: AboutInstructorsCopy,
): readonly InstructorProfile[] {
  const names = resolveInstructorNames(copy);

  return instructorMedia.map((media, index) => {
    const name = names[index] ?? "";
    const role = copy.paragraphs[index * 2] ?? "";
    const description = copy.paragraphs[index * 2 + 1] ?? "";

    return {
      ...media,
      name,
      role,
      description,
      alt: createAltText(name, role),
    };
  });
}

import type { AboutInstructorsContent } from "../../types/about-instructors";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("about-instructors", [
  "eyebrow",
  "heading",
  "intro",
  "instructors",
]);

/** About instructors copy, including each profile's name, role, bio and alt. */
export const aboutInstructorsContent: AboutInstructorsContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  instructors: copy.instructors,
};

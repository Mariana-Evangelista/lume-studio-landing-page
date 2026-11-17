import type { AboutClassesContent } from "../../types/about-classes";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("about-classes", [
  "eyebrow",
  "heading",
  "intro",
  "classCards",
]);

/** About classes copy, including each card's title, description, CTA and alt. */
export const aboutClassesContent: AboutClassesContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  classCards: copy.classCards,
};

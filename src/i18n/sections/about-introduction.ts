import type { AboutIntroductionContent } from "../../types/about-introduction";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("about-introduction", [
  "eyebrow",
  "heading",
  "subheading",
  "lead",
  "body",
  "imageAlt",
]);

/** About introduction copy, with the studio photograph alt kept with its asset. */
export const aboutIntroductionContent: AboutIntroductionContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  subheading: copy.subheading,
  lead: copy.lead,
  body: copy.body,
  imageAlt: copy.imageAlt,
};

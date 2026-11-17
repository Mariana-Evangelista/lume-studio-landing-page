import type { AboutFirstVisitContent } from "../../types/about-first-visit";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("about-first-visit", [
  "eyebrow",
  "heading",
  "intro",
  "steps",
]);

/** About first visit copy: the three-step sequence before a first class. */
export const aboutFirstVisitContent: AboutFirstVisitContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  steps: copy.steps,
};

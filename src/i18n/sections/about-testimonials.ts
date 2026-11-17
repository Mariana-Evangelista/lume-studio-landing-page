import type { AboutTestimonialsContent } from "../../types/about-testimonials";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("about-testimonials", [
  "eyebrow",
  "heading",
  "intro",
  "conceptNote",
  "quotes",
]);

/** About testimonials copy, including the fictional-content label and quotes. */
export const aboutTestimonialsContent: AboutTestimonialsContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  conceptNote: copy.conceptNote,
  quotes: copy.quotes,
};

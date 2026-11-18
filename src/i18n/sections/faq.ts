import type { FaqContent } from "../../types/faq";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("faq", ["eyebrow", "heading", "intro", "items"]);

/** FAQ copy: section header plus every question and answer. */
export const faqContent: FaqContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  items: copy.items,
};

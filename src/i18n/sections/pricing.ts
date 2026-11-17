import type { PricingContent } from "../../types/pricing";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("pricing", [
  "eyebrow",
  "heading",
  "intro",
  "plans",
  "disclaimer",
]);

/** Pricing copy, including every plan and the concept-pricing disclaimer. */
export const pricingContent: PricingContent = {
  eyebrow: copy.eyebrow,
  heading: copy.heading,
  intro: copy.intro,
  plans: copy.plans,
  disclaimer: copy.disclaimer,
};

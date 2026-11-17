import { BOOKING_URL } from "../../config/links";
import type { HeroContent } from "../../types/hero";
import { copyFromSpec } from "../page-spec";

const copy = copyFromSpec("hero", [
  "eyebrow",
  "mainText",
  "supportingText",
  "actions",
]);

/** Hero copy paired with the PageSpec-owned destinations. */
export const heroContent: HeroContent = {
  eyebrow: copy.eyebrow,
  heading: copy.mainText,
  supportingText: copy.supportingText,
  primaryAction: {
    label: copy.actions.primaryCta,
    href: BOOKING_URL,
  },
  secondaryAction: {
    label: copy.actions.secondaryCta,
    href: "#about-introduction",
  },
};

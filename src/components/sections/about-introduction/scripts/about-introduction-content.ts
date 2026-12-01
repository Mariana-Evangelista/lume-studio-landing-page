import type { AboutIntroductionCopy } from "../../../../static-data/types";

export type IntroHeading = {
  readonly firstLine: string;
  readonly secondLine: string;
};

export function formatEyebrow(value: string): string {
  const lowerCased = value.toLocaleLowerCase();

  return lowerCased.charAt(0).toLocaleUpperCase() + lowerCased.slice(1);
}

export function splitIntroHeadline(copy: AboutIntroductionCopy): IntroHeading {
  const headline = copy.headline.trim();
  const secondLine = copy.texts
    .map((text) => text.trim())
    .find((text) => text.length > 0 && text !== headline && headline.endsWith(text));

  if (!secondLine) {
    return { firstLine: headline, secondLine: "" };
  }

  return {
    firstLine: headline.slice(0, headline.length - secondLine.length).trim(),
    secondLine,
  };
}

export const studioPlateAlt = "The Lume studio practice room in natural light.";

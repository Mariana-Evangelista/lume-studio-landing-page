import { vercelStegaSplit } from "@vercel/stega";
import type { AboutIntroductionCopy } from "../../../../static-data/types";

export type IntroHeading = {
  readonly firstLine: string;
  readonly secondLine: string;
};

export function splitIntroHeadline(copy: AboutIntroductionCopy): IntroHeading {
  const { cleaned, encoded } = vercelStegaSplit(copy.headline);
  const headline = cleaned.trim();
  const secondLine = copy.texts
    .map((text) => vercelStegaSplit(text).cleaned.trim())
    .find((text) => text.length > 0 && text !== headline && headline.endsWith(text));

  if (!secondLine) {
    return { firstLine: `${headline}${encoded}`, secondLine: "" };
  }

  return {
    firstLine: headline.slice(0, headline.length - secondLine.length).trim(),
    secondLine: `${secondLine}${encoded}`,
  };
}

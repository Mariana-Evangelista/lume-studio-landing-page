import type { HeroCopy } from "../../../../static-data/types";

export type HeroHeading = {
  readonly firstLine: string;
  readonly secondLine: string;
};

export function splitHeroHeadline(headline: string): HeroHeading {
  const trimmed = headline.trim();
  const words = trimmed.split(/\s+/);

  if (words.length < 2) {
    return { firstLine: trimmed, secondLine: "" };
  }

  const middle = trimmed.length / 2;
  let width = 0;
  let splitIndex = 1;

  for (let index = 0; index < words.length - 1; index += 1) {
    width += words[index].length + (index > 0 ? 1 : 0);
    splitIndex = index + 1;
    if (width >= middle) break;
  }

  return {
    firstLine: words.slice(0, splitIndex).join(" "),
    secondLine: words.slice(splitIndex).join(" "),
  };
}

export function resolveFilmControlLabel(copy: HeroCopy): string {
  const heading = splitHeroHeadline(copy.headline);
  const knownCopy = new Set([
    copy.eyebrow,
    copy.headline,
    heading.firstLine,
    heading.secondLine,
    copy.cta.label,
  ]);

  const candidates = copy.texts.filter((text) => !knownCopy.has(text));

  return candidates.find((text) => text !== text.toUpperCase()) ?? candidates[0] ?? copy.cta.label;
}

export function toSentenceCase(value: string): string {
  const lowerCased = value.toLocaleLowerCase();

  return lowerCased.charAt(0).toLocaleUpperCase() + lowerCased.slice(1);
}

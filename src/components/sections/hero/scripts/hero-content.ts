import { vercelStegaSplit } from "@vercel/stega";

export type HeroHeading = {
  readonly firstLine: string;
  readonly secondLine: string;
};

export function splitHeroHeadline(headline: string): HeroHeading {
  const { cleaned, encoded } = vercelStegaSplit(headline);
  const trimmed = cleaned.trim();
  const words = trimmed.split(/\s+/);

  if (words.length < 2) {
    return { firstLine: trimmed, secondLine: encoded };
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
    secondLine: `${words.slice(splitIndex).join(" ")}${encoded}`,
  };
}

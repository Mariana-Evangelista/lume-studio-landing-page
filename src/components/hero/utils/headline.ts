import type { HeroHeadlineLines } from "../../../types/hero";

/**
 * Splits the headline into two balanced display lines.
 *
 * The prototypes break the hero title after "meets"; balancing by character
 * count reproduces that break today and keeps the composition stable if the
 * title is edited in Sanity.
 */
export const splitHeadline = (text: string): HeroHeadlineLines => {
  const words = text.trim().split(/\s+/).filter(Boolean);

  if (words.length < 2) {
    return { first: text.trim(), second: "" };
  }

  let splitIndex = 1;
  let smallestDelta = Number.POSITIVE_INFINITY;

  for (let index = 1; index < words.length; index += 1) {
    const firstLength = words.slice(0, index).join(" ").length;
    const secondLength = words.slice(index).join(" ").length;
    const delta = Math.abs(firstLength - secondLength);

    if (delta < smallestDelta) {
      smallestDelta = delta;
      splitIndex = index;
    }
  }

  return {
    first: words.slice(0, splitIndex).join(" "),
    second: words.slice(splitIndex).join(" "),
  };
};

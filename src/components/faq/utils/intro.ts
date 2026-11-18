import type { FaqIntroParts } from "../../../types/faq";

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/**
 * Splits the intro around the studio email so the address can render as a
 * mailto link without retyping the PageSpec sentence or the address itself.
 */
export const splitIntroEmail = (intro: string): FaqIntroParts | null => {
  const match = EMAIL_PATTERN.exec(intro);

  if (!match || match.index === undefined) return null;

  return {
    before: intro.slice(0, match.index),
    email: match[0],
    after: intro.slice(match.index + match[0].length),
  };
};

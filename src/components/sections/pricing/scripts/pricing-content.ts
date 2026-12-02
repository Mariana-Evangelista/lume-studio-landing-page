import type { CopyLink, PricingCopy } from "../../../../static-data/types";

export type PricingHeadline = {
  readonly lead: string;
  readonly accent: string;
};

export type PricingPlan = {
  readonly name: string;
  readonly description: string;
  readonly detail: string;
  readonly amount: string;
  readonly period: string;
  readonly link: CopyLink;
  readonly featured: boolean;
};

export type PricingContent = {
  readonly headline: PricingHeadline;
  readonly lede: string;
  readonly plans: readonly PricingPlan[];
  readonly note: string;
  readonly trialNote: string;
  readonly cta: CopyLink;
};

type PricingPrice = {
  readonly amount: string;
  readonly period: string;
};

const AMOUNT_PATTERN = /^(\$\d[\d,]*)\s+(.+)$/;
const CAPS_PATTERN = /^[A-Z0-9$.,\s&'-]+$/;
const DESCRIPTION_OFFSET = 1;

function normalize(values: readonly string[]): readonly string[] {
  return values.map((value) => value.trim()).filter((value) => value.length > 0);
}

function resolveFragments(copy: PricingCopy): readonly string[] {
  return normalize([copy.body, ...copy.paragraphs, ...copy.links.map((link) => link.label)]);
}

function resolvePlanNames(copy: PricingCopy): readonly string[] {
  const fragments = resolveFragments(copy);
  const reserved = new Set([...fragments, copy.eyebrow.trim(), copy.headline.trim()]);

  return normalize(copy.texts).filter(
    (value) =>
      !reserved.has(value) &&
      !value.startsWith("$") &&
      !CAPS_PATTERN.test(value) &&
      !value.endsWith(".") &&
      !fragments.some((fragment) => value.includes(fragment)),
  );
}

function resolvePlanPrices(copy: PricingCopy): readonly PricingPrice[] {
  const prices: PricingPrice[] = [];

  for (const value of normalize(copy.texts)) {
    const match = AMOUNT_PATTERN.exec(value);
    if (match) {
      prices.push({ amount: match[1] ?? "", period: match[2] ?? "" });
    }
  }

  return prices;
}

function resolveHeadline(copy: PricingCopy): PricingHeadline {
  const headline = copy.headline.trim();
  const accent =
    normalize(copy.texts)
      .filter((value) => value !== headline && headline.endsWith(value))
      .sort((left, right) => right.length - left.length)[0] ?? "";

  if (accent.length === 0) {
    return { lead: headline, accent: "" };
  }

  return {
    lead: headline.slice(0, headline.length - accent.length).trim(),
    accent,
  };
}

function resolvePlanCount(copy: PricingCopy): number {
  return Math.min(resolvePlanNames(copy).length, resolvePlanPrices(copy).length);
}

function resolveNote(copy: PricingCopy, planCount: number): string {
  const nextParagraph = copy.paragraphs[DESCRIPTION_OFFSET + planCount + 1]?.trim();
  if (nextParagraph) return nextParagraph;

  return copy.paragraphs[copy.paragraphs.length - 1]?.trim() ?? copy.body.trim();
}

export function resolvePricingContent(copy: PricingCopy): PricingContent {
  const names = resolvePlanNames(copy);
  const prices = resolvePlanPrices(copy);
  const planCount = resolvePlanCount(copy);
  const feature = copy.paragraphs[DESCRIPTION_OFFSET + planCount]?.trim() ?? "";

  const plans = Array.from({ length: planCount }, (_, index) => {
    const price = prices[index];

    return {
      name: names[index] ?? "",
      description: copy.paragraphs[DESCRIPTION_OFFSET + index]?.trim() ?? "",
      detail: index === planCount - 1 ? feature : "",
      amount: price?.amount ?? "",
      period: price?.period ?? "",
      link: copy.links[index] ?? copy.cta,
      featured: index === 0,
    };
  });

  return {
    headline: resolveHeadline(copy),
    lede: copy.body.trim(),
    plans,
    note: resolveNote(copy, planCount),
    trialNote: copy.trialNote.trim(),
    cta: copy.cta,
  };
}

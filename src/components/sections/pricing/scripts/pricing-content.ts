import { vercelStegaSplit } from "@vercel/stega";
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
  readonly cta: CopyLink;
};

function clean(value: string): string {
  return vercelStegaSplit(value).cleaned.trim();
}

function visibleTexts(values: readonly string[]): readonly string[] {
  return values.map(clean).filter((value) => value.length > 0);
}

function resolveHeadline(copy: PricingCopy): PricingHeadline {
  const { cleaned, encoded } = vercelStegaSplit(copy.headline);
  const headline = cleaned.trim();
  const accent =
    visibleTexts(copy.texts)
      .filter((value) => value !== headline && headline.endsWith(value))
      .sort((left, right) => right.length - left.length)[0] ?? "";

  if (accent.length === 0) {
    return { lead: `${headline}${encoded}`, accent: "" };
  }

  return {
    lead: headline.slice(0, headline.length - accent.length).trim(),
    accent: `${accent}${encoded}`,
  };
}

function resolveNote(copy: PricingCopy): string {
  const last = copy.paragraphs[copy.paragraphs.length - 1];
  return last && clean(last).length > 0 ? last : copy.body;
}

export function resolvePricingContent(copy: PricingCopy): PricingContent {
  const plans = copy.plans.map((plan, index) => ({
    ...plan,
    link: copy.links[index] ?? copy.cta,
    featured: index === 0,
  }));

  return {
    headline: resolveHeadline(copy),
    lede: copy.body,
    plans,
    note: resolveNote(copy),
    cta: copy.cta,
  };
}

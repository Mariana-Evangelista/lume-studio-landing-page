import type { PricingPlanCopy } from "../page-spec";

/** Copy rendered by the pricing section. */
export interface PricingContent {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
  readonly plans: readonly PricingPlanCopy[];
  readonly disclaimer: string;
}

/**
 * One rendered plan: PageSpec copy plus the reserved anchor id and the
 * prototype's featured state.
 */
export interface PricingPlanView extends PricingPlanCopy {
  readonly id: string;
  readonly featured: boolean;
}

/** Props for a single pricing card. */
export interface PricingCardProps {
  readonly plan: PricingPlanView;
}

/** Props for the price line, kept separate so the numeric weight is consistent. */
export interface PricingPriceProps {
  readonly price: string;
  readonly period: string;
  readonly featured: boolean;
}

/**
 * A plan's supporting line split so the lead phrase can be emphasised without
 * retyping the PageSpec string.
 */
export interface PricingOptionParts {
  readonly lead: string;
  readonly rest: string;
}

/** Props for the React carousel controls island. */
export interface PricingCarouselProps {
  readonly trackId: string;
  readonly previousLabel: string;
  readonly nextLabel: string;
}

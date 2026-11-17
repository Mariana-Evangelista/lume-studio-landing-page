/**
 * Anchor ids reserved for the pricing cards.
 *
 * The class cards link to these ids, so the pricing section must render the
 * matching id on each plan card for the in-page links to resolve.
 */
export const PRICING_PLAN_ANCHORS = {
  smallGroup: "pricing-small-group",
  private: "pricing-private",
  introductoryTrial: "pricing-introductory-trial",
} as const;

/**
 * Accessible names for the tablet carousel controls.
 *
 * The PageSpec defines no copy for these controls, so the names stay
 * functional and minimal instead of inventing editorial copy. They are
 * announced to assistive technology only.
 */
export const PRICING_CAROUSEL_LABELS = {
  previous: "Previous pricing plan",
  next: "Next pricing plan",
} as const;

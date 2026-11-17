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

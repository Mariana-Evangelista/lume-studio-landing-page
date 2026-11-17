import { PRICING_PLAN_ANCHORS } from "../../../config/pricing";
import type { PricingPlanCopy } from "../../../types/page-spec";
import type { PricingPlanView } from "../../../types/pricing";

/**
 * Anchor ids in the PageSpec pricing order: small group, introductory trial,
 * private. The class cards link to these ids, so array order and the mapped
 * ids must stay aligned.
 */
const PLAN_IDS = [
  PRICING_PLAN_ANCHORS.smallGroup,
  PRICING_PLAN_ANCHORS.introductoryTrial,
  PRICING_PLAN_ANCHORS.private,
] as const;

export const buildPricingPlans = (
  plans: readonly PricingPlanCopy[],
): readonly PricingPlanView[] =>
  plans.map((plan, index) => {
    const id = PLAN_IDS[index];

    if (!id) {
      throw new Error(
        `Pricing plan ${index + 1} has no reserved anchor id. Update PRICING_PLAN_ANCHORS.`,
      );
    }

    return { ...plan, id, featured: Boolean(plan.badge) };
  });

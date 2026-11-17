import type { PricingOptionParts } from "../../../types/pricing";

const DASH_SEPARATOR = " — ";

/**
 * Splits the PageSpec supporting line so its lead phrase can be emphasised.
 *
 * Lines either use an em dash before a detail ("Twice a week — $329") or open
 * with a single emphasised word ("Includes a ten minute introduction"). The
 * original string is never retyped: both halves are slices of the PageSpec
 * value, and the dash stays attached to the trailing half.
 */
export const splitPricingOption = (option: string): PricingOptionParts => {
  const separatorIndex = option.indexOf(DASH_SEPARATOR);

  if (separatorIndex === -1) {
    const [lead, ...rest] = option.split(" ");
    return {
      lead: lead ?? option,
      rest: rest.length > 0 ? ` ${rest.join(" ")}` : "",
    };
  }

  return {
    lead: option.slice(0, separatorIndex),
    rest: option.slice(separatorIndex),
  };
};

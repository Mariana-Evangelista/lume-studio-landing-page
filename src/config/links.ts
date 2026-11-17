import { pageSpec } from "./page-spec";

const bookingBehavior = pageSpec.behaviors.find(
  ({ id }) => id === "booking-cta",
);

const bookingUrl = bookingBehavior?.action
  .match(/https?:\/\/[^\s"']+/)?.[0]
  .replace(/[.,;:]+$/, "");

if (!bookingUrl) {
  throw new Error(
    "PageSpec behavior 'booking-cta' must include a destination URL in its action.",
  );
}

/** Single destination shared by every booking CTA in the page. */
export const BOOKING_URL = bookingUrl;

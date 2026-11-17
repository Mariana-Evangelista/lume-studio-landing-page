import type { ImageMetadata } from "astro";
import instructorFounderImage from "../assets/about-us-instructors/instructor-founder.jpg";
import instructorSeniorImage from "../assets/about-us-instructors/instructor-senior.jpg";

/**
 * Confirmed identity-to-file mapping for the shipped instructor portraits.
 *
 * Verified against the desktop prototype, which pairs each portrait with the
 * name printed beneath it, and against the PageSpec image alt text:
 * - `instructor-founder.jpg` shows a woman seated cross-legged on a mat in
 *   front of the studio wordmark wall, matching Emily Carter (A08).
 * - `instructor-senior.jpg` shows a man leaning against a studio rail,
 *   matching James Brooks (A09).
 *
 * Keyed by instructor name rather than array order so a future PageSpec
 * reorder cannot silently swap the two identities.
 */
export const INSTRUCTOR_PORTRAITS: Readonly<Record<string, ImageMetadata>> = {
  "Emily Carter": instructorFounderImage,
  "James Brooks": instructorSeniorImage,
};

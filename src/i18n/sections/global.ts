import { copyFromSpec } from "../page-spec";

const headerCopy = copyFromSpec("header", ["brand"]);

/**
 * The PageSpec has no skip-link label yet, but the accessibility requirements
 * make the control mandatory. Keep the fallback centralized here rather than
 * baking a user-facing string into the layout.
 */
const SKIP_LINK_LABEL = "Skip to main content";

/** Copy shared by the document shell before any section is rendered. */
export const globalCopy = {
  siteName: headerCopy.brand,
  skipLink: SKIP_LINK_LABEL,
} as const;

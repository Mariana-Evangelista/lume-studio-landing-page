import { createStudioConfig } from "./src/sanity/studio-config";
import { resolveStudioSettings } from "./src/sanity/studio-settings";

/**
 * Sanity Studio configuration for the editorial surface at /admin.
 *
 * Project id, dataset and API version come from SANITY_PROJECT_ID,
 * SANITY_DATASET and SANITY_API_VERSION, falling back to
 * `integrations.sanity` in page-spec.json. While the spec still carries
 * REPLACE_WITH_* placeholders the Studio builds but cannot connect; setting
 * the environment variables is the whole handoff.
 */
export default createStudioConfig(resolveStudioSettings());

import { pageSpec } from "../config/page-spec";
import type { StudioSettings } from "../types/global";

const PLACEHOLDER_PREFIX = "REPLACE_WITH_";

const isConfiguredValue = (value: string | undefined): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  !value.trim().startsWith(PLACEHOLDER_PREFIX);

const readEnvironment = (): NodeJS.ProcessEnv =>
  typeof process !== "undefined" && process.env ? process.env : {};

const pickValue = (
  fromEnvironment: string | undefined,
  fromSpec: string | undefined,
  label: string,
): string => {
  const value = isConfiguredValue(fromEnvironment)
    ? fromEnvironment.trim()
    : fromSpec?.trim();

  if (!value) {
    throw new Error(
      `The Sanity Studio needs a ${label}. Set it in page-spec.json (integrations.sanity) or the matching environment variable.`,
    );
  }

  return value;
};

/**
 * Resolves the Studio connection from the environment, with PageSpec values as
 * the fallback. While the spec still carries `REPLACE_WITH_*` placeholders the
 * Studio builds and prerenders but cannot connect; real environment values
 * connect it without a code change.
 */
export const resolveStudioSettings = (
  environment: NodeJS.ProcessEnv = readEnvironment(),
): StudioSettings => {
  const integration = pageSpec.integrations.sanity;

  if (!integration) {
    throw new Error(
      "The editorial surface at /admin requires integrations.sanity in page-spec.json.",
    );
  }

  return {
    projectId: pickValue(
      environment.SANITY_PROJECT_ID,
      integration.projectId,
      "project id",
    ),
    dataset: pickValue(
      environment.SANITY_DATASET,
      integration.dataset,
      "dataset",
    ),
    apiVersion: pickValue(
      environment.SANITY_API_VERSION,
      integration.apiVersion,
      "API version",
    ),
  };
};

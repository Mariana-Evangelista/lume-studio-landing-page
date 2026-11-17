import { createClient, type SanityClient } from "@sanity/client";
import {
  createImageUrlBuilder,
  type SanityImageSource,
} from "@sanity/image-url";

import { pageSpec } from "../config/page-spec";
import type { SanityConfig } from "../types/global";
import { SITE_CONTENT_QUERY } from "./queries";

/**
 * Server-only Sanity read layer.
 *
 * The read token is read from `SANITY_READ_TOKEN` and handed only to the
 * Sanity client constructed here. Importing this module from client-side code
 * fails loudly instead of shipping the token to the browser.
 */
if (typeof window !== "undefined") {
  throw new Error(
    "src/sanity/client.ts is server-only and must never be imported into client-side code.",
  );
}

const READ_TOKEN_ENV = "SANITY_READ_TOKEN";
const PLACEHOLDER_PREFIX = "REPLACE_WITH_";
const REQUEST_TIMEOUT_MS = 8_000;
const SUPPORTING_IMAGE_MAX_WIDTH = 1_600;

const isConfiguredValue = (value: string | undefined): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  !value.trim().startsWith(PLACEHOLDER_PREFIX);

const pickConfiguredValue = (
  fromEnv: string | undefined,
  fromSpec: string | undefined,
): string | null => {
  if (isConfiguredValue(fromEnv)) return fromEnv.trim();
  if (isConfiguredValue(fromSpec)) return fromSpec.trim();
  return null;
};

/**
 * Resolves Sanity settings from the environment, with the PageSpec as fallback.
 *
 * Returns null while the PageSpec still carries `REPLACE_WITH_*` placeholders
 * and no real values are set, which is how the build stays offline by default.
 */
export const readSanityConfig = (
  env: NodeJS.ProcessEnv = process.env,
): SanityConfig | null => {
  const integration = pageSpec.integrations.sanity;
  if (!integration) return null;

  const projectId = pickConfiguredValue(
    env.SANITY_PROJECT_ID,
    integration.projectId,
  );
  const dataset = pickConfiguredValue(env.SANITY_DATASET, integration.dataset);
  const apiVersion = pickConfiguredValue(
    env.SANITY_API_VERSION,
    integration.apiVersion,
  );

  if (!projectId || !dataset || !apiVersion) return null;

  const readToken = isConfiguredValue(env[READ_TOKEN_ENV])
    ? env[READ_TOKEN_ENV].trim()
    : undefined;

  return readToken
    ? { projectId, dataset, apiVersion, readToken }
    : { projectId, dataset, apiVersion };
};

export const isSanityConfigured = (): boolean => readSanityConfig() !== null;

const clientCacheKey = (config: SanityConfig): string =>
  [
    config.projectId,
    config.dataset,
    config.apiVersion,
    config.readToken ? "authenticated" : "public",
  ].join("|");

let cachedClient: { key: string; client: SanityClient } | null = null;

/** Returns a memoized read client, or null while Sanity is unconfigured. */
export const getSanityClient = (): SanityClient | null => {
  const config = readSanityConfig();
  if (!config) return null;

  const key = clientCacheKey(config);
  if (cachedClient?.key === key) return cachedClient.client;

  const client = createClient({
    projectId: config.projectId,
    dataset: config.dataset,
    apiVersion: config.apiVersion,
    perspective: "published",
    useCdn: config.readToken === undefined,
    // A build-time read should fail fast and fall back rather than retry.
    maxRetries: 1,
    ...(config.readToken ? { token: config.readToken } : {}),
  });

  cachedClient = { key, client };
  return client;
};

/**
 * Bounds the request so an unreachable CMS cannot stall a build indefinitely.
 * The timer is unref'd, so it never keeps the process alive on its own.
 */
const withRequestTimeout = async <T>(request: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(new Error(`Sanity request exceeded ${REQUEST_TIMEOUT_MS}ms`)),
      REQUEST_TIMEOUT_MS,
    );
    timer.unref();
  });

  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Fetches the single content document.
 *
 * Resolves with null when Sanity is not configured, so callers never need to
 * branch on placeholder credentials. Network errors are left to the resolver,
 * which is the layer that decides to fall back to PageSpec defaults.
 */
export const fetchSiteContentDocument = async (): Promise<unknown | null> => {
  const client = getSanityClient();
  if (!client) return null;
  return withRequestTimeout(client.fetch<unknown>(SITE_CONTENT_QUERY));
};

/**
 * Builds a CDN URL for an allowlisted supporting image.
 *
 * Only `projectId`/`dataset` are used, so no credential is ever embedded in a
 * URL that can reach the browser.
 */
export const buildSupportingImageUrl = (
  source: unknown,
  config: SanityConfig | null = readSanityConfig(),
): string | null => {
  if (!config) return null;

  try {
    return createImageUrlBuilder({
      projectId: config.projectId,
      dataset: config.dataset,
    })
      .image(source as SanityImageSource)
      .width(SUPPORTING_IMAGE_MAX_WIDTH)
      .fit("max")
      .auto("format")
      .url();
  } catch {
    return null;
  }
};

import { createClient, type SanityClient } from "@sanity/client";
import {
  SANITY_API_VERSION,
  SANITY_DATASET,
  SANITY_PROJECT_ID,
  SANITY_READ_TOKEN_ENV,
} from "./config";
import { readServerEnv } from "./server-env";

let readClient: SanityClient | null | undefined;

export function getSanityReadClient(): SanityClient | null {
  if (readClient !== undefined) return readClient;

  const token = readServerEnv(SANITY_READ_TOKEN_ENV);
  const projectId =
    readServerEnv("SANITY_PROJECT_ID") ??
    readServerEnv("PUBLIC_SANITY_PROJECT_ID") ??
    SANITY_PROJECT_ID;
  const dataset =
    readServerEnv("SANITY_DATASET") ?? readServerEnv("PUBLIC_SANITY_DATASET") ?? SANITY_DATASET;
  const apiVersion = readServerEnv("SANITY_API_VERSION") ?? SANITY_API_VERSION;

  readClient =
    token === undefined
      ? null
      : createClient({ projectId, dataset, apiVersion, token, useCdn: false });

  return readClient;
}

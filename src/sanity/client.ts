import { createClient, type SanityClient } from "@sanity/client";
import {
  SANITY_API_VERSION,
  SANITY_DATASET,
  SANITY_PROJECT_ID,
  SANITY_READ_TOKEN_ENV,
} from "./config";

let readClient: SanityClient | null | undefined;

function readEnvironment(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== "string") return undefined;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getSanityReadClient(): SanityClient | null {
  if (readClient !== undefined) return readClient;

  const token = readEnvironment(SANITY_READ_TOKEN_ENV);
  const projectId = readEnvironment("SANITY_PROJECT_ID") ?? SANITY_PROJECT_ID;
  const dataset = readEnvironment("SANITY_DATASET") ?? SANITY_DATASET;
  const apiVersion = readEnvironment("SANITY_API_VERSION") ?? SANITY_API_VERSION;

  readClient =
    token === undefined
      ? null
      : createClient({ projectId, dataset, apiVersion, token, useCdn: false });

  return readClient;
}

import { createClient, type SanityClient } from "@sanity/client";
import { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } from "../config";
import { loadSanityEnv, readEnv, requireEnv } from "./env";

export function sanityProjectId(): string {
  return readEnv("SANITY_PROJECT_ID") ?? readEnv("PUBLIC_SANITY_PROJECT_ID") ?? SANITY_PROJECT_ID;
}

export function sanityDataset(): string {
  return readEnv("SANITY_DATASET") ?? readEnv("PUBLIC_SANITY_DATASET") ?? SANITY_DATASET;
}

export function sanityApiVersion(): string {
  return readEnv("SANITY_API_VERSION") ?? SANITY_API_VERSION;
}

export function readClient(): SanityClient {
  loadSanityEnv();
  return createClient({
    projectId: sanityProjectId(),
    dataset: sanityDataset(),
    apiVersion: sanityApiVersion(),
    token: requireEnv("SANITY_READ_TOKEN"),
    useCdn: false,
  });
}

export function writeClient(): SanityClient {
  loadSanityEnv();
  return createClient({
    projectId: sanityProjectId(),
    dataset: sanityDataset(),
    apiVersion: sanityApiVersion(),
    token: requireEnv("SANITY_WRITE_TOKEN"),
    useCdn: false,
  });
}

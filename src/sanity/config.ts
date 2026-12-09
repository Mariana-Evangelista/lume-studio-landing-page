type SanityMetaEnv = Record<string, string | boolean | undefined>;

const metaEnv = (import.meta as ImportMeta & { env?: SanityMetaEnv }).env ?? {};
const processEnv = typeof process === "undefined" ? {} : process.env;

function readString(...values: Array<string | boolean | undefined>): string | undefined {
  for (const value of values) {
    if (typeof value !== "string") continue;

    const trimmed = value.trim();
    if (trimmed.length > 0) return trimmed;
  }

  return undefined;
}

const sanityEnvironment = readString(
  processEnv.SANITY_ENV,
  processEnv.PUBLIC_SANITY_ENV,
)?.toLowerCase();
const buildIsProduction =
  metaEnv.PROD === true || metaEnv.MODE === "production" || processEnv.NODE_ENV === "production";
const isProduction =
  sanityEnvironment === "production" || (sanityEnvironment !== "development" && buildIsProduction);

export const SANITY_DOCUMENT_TYPE = "siteContent";
export const SANITY_PROJECT_ID =
  readString(
    metaEnv.PUBLIC_SANITY_PROJECT_ID,
    processEnv.PUBLIC_SANITY_PROJECT_ID,
    processEnv.SANITY_PROJECT_ID,
  ) ?? "zpus3dpa";
export const SANITY_DATASET =
  readString(
    metaEnv.PUBLIC_SANITY_DATASET,
    processEnv.PUBLIC_SANITY_DATASET,
    processEnv.SANITY_DATASET,
  ) ?? (isProduction ? "production" : "develop");
export const SANITY_PUBLISH_MODE: "auto" | "manual" = "auto";
export const SANITY_API_VERSION =
  readString(metaEnv.PUBLIC_SANITY_API_VERSION, processEnv.SANITY_API_VERSION) ?? "2026-01-01";
export const SANITY_READ_TOKEN_ENV = "SANITY_READ_TOKEN";
export const SANITY_PREVIEW_SECRET_ENV = "SANITY_PREVIEW_SECRET";
export const SANITY_PREVIEW_PATH = "/preview";

import { SANITY_PREVIEW_SECRET_ENV } from "../config";
import { hasValidRelaySecret } from "../relay-auth";
import { readServerEnv } from "../server-env";

export function getPreviewSecret(): string | null {
  const value = readServerEnv(SANITY_PREVIEW_SECRET_ENV);
  return value ?? null;
}

export function isPreviewSecretMatch(
  candidate: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  return hasValidRelaySecret(candidate, expected);
}

export function isValidPreviewSecret(candidate: string | null | undefined): boolean {
  return isPreviewSecretMatch(candidate, getPreviewSecret());
}

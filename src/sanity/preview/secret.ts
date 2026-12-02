import { timingSafeEqual } from "node:crypto";
import { SANITY_PREVIEW_SECRET_ENV } from "../config";

export function getPreviewSecret(): string | null {
  const value = process.env[SANITY_PREVIEW_SECRET_ENV];
  const secret = typeof value === "string" ? value.trim() : "";
  return secret.length > 0 ? secret : null;
}

export function isPreviewSecretMatch(
  candidate: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (typeof candidate !== "string" || typeof expected !== "string") return false;
  if (expected.length === 0) return false;

  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  if (candidateBuffer.length !== expectedBuffer.length) return false;

  return timingSafeEqual(candidateBuffer, expectedBuffer);
}

export function isValidPreviewSecret(candidate: string | null | undefined): boolean {
  return isPreviewSecretMatch(candidate, getPreviewSecret());
}

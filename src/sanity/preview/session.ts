import { createHmac, timingSafeEqual } from "node:crypto";

export const PREVIEW_SESSION_TTL_MS = 60 * 60 * 1000;

function signSession(secret: string, expiresAt: number): string {
  return createHmac("sha256", secret).update(`sanity-preview:${expiresAt}`).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;

  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function createPreviewSession(secret: string, now: number = Date.now()): string {
  const expiresAt = now + PREVIEW_SESSION_TTL_MS;
  return `${expiresAt}.${signSession(secret, expiresAt)}`;
}

export function verifyPreviewSession(
  token: string | null | undefined,
  secret: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (typeof token !== "string" || typeof secret !== "string") return false;
  if (secret.length === 0) return false;

  const separator = token.indexOf(".");
  if (separator <= 0) return false;

  const expiresAt = Number(token.slice(0, separator));
  const signature = token.slice(separator + 1);
  if (!Number.isFinite(expiresAt) || expiresAt <= now || signature.length === 0) return false;

  return safeEqual(signature, signSession(secret, expiresAt));
}

import { timingSafeEqual } from "node:crypto";

export function hasValidRelaySecret(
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

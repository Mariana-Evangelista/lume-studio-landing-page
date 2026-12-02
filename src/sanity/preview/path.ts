import { SANITY_PREVIEW_PATH } from "../config";

const UNSAFE_PATH_CHARACTERS = new Set(["\\", "?", "#"]);

function hasUnsafePathCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint < 0x20 || codePoint === 0x7f) return true;
    if (UNSAFE_PATH_CHARACTERS.has(character)) return true;
  }

  return false;
}

export function resolvePreviewPathname(pathname: string | null | undefined): string | null {
  if (typeof pathname !== "string") return null;

  const candidate = pathname.trim();
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;
  if (hasUnsafePathCharacter(candidate)) return null;
  if (candidate === SANITY_PREVIEW_PATH || candidate.startsWith(`${SANITY_PREVIEW_PATH}/`)) {
    return candidate;
  }
  if (candidate === "/") return SANITY_PREVIEW_PATH;

  return `${SANITY_PREVIEW_PATH}${candidate}`;
}

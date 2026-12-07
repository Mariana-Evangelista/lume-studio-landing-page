const ALLOWED_PREFIX = /^(https?:\/\/|mailto:|tel:|\/|#)/i;

export function isValidHref(value: string): boolean {
  const candidate = value.trim();
  if (candidate.length === 0 || candidate.length > 2048) return false;
  if (
    candidate.split("").some((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) {
    return false;
  }
  if (/^(javascript|data|vbscript):/i.test(candidate)) return false;
  return ALLOWED_PREFIX.test(candidate);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function readArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export function readOptionalText(
  value: unknown,
  fallback: string | undefined,
  maxLength: number,
): string | undefined {
  if (typeof value !== "string") return fallback;

  const text = value.trim();
  if (text.length === 0 || text.length > maxLength) return fallback;
  if (text.includes("<") || text.includes(">")) return fallback;

  return text;
}

export function readText(value: unknown, fallback: string, maxLength: number): string {
  return readOptionalText(value, fallback, maxLength) ?? fallback;
}

export function readTextList(
  value: unknown,
  fallback: readonly string[],
  maxLength: number,
): readonly string[] {
  const candidates = readArray(value);
  return fallback.map((item, index) => readText(candidates[index], item, maxLength));
}

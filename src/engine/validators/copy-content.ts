export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function findDirectEntry(value: unknown, key: string): unknown {
  if (!isRecord(value)) return undefined;
  if (key in value) return value[key];

  let current: unknown = value;
  for (const segment of key.split(".")) {
    if (!isRecord(current) || !(segment in current)) return undefined;
    current = current[segment];
  }

  return current;
}

export function findCopyEntry(value: unknown, key: string): unknown {
  const direct = findDirectEntry(value, key);
  if (direct !== undefined) return direct;
  if (!isRecord(value)) return undefined;

  for (const child of Object.values(value)) {
    const found = findCopyEntry(child, key);
    if (found !== undefined) return found;
  }

  return undefined;
}

export function hasVisibleText(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(hasVisibleText);
  if (!isRecord(value)) return false;

  return Object.entries(value).some(([key, entry]) => key !== "guidance" && hasVisibleText(entry));
}

export function hasDirectVisibleText(value: unknown, key: string): boolean {
  return hasVisibleText(findDirectEntry(value, key));
}

export function findVisibleCopyKey(
  copy: unknown,
  candidates: readonly string[],
): string | undefined {
  for (const candidate of candidates) {
    if (candidate.length === 0) continue;
    if (hasVisibleText(findDirectEntry(copy, candidate))) return candidate;
  }

  for (const candidate of candidates) {
    if (candidate.length === 0) continue;
    const entry = findCopyEntry(copy, candidate);
    if (entry !== undefined && hasVisibleText(entry)) return candidate;
  }

  return undefined;
}

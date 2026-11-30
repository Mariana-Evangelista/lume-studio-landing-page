import type { ManifestText } from "../../../engine/schemas";

export type VisualGateTextCheck = {
  viewport: string;
  sectionId: string;
  missing: string[];
  truncated: string[];
};

export function normalizeVisibleText(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function checkManifestTexts(input: {
  viewport: string;
  sectionId: string;
  expected: ManifestText[];
  actualText: string;
}): VisualGateTextCheck {
  const actual = normalizeVisibleText(input.actualText);
  const missing: string[] = [];
  const truncated: string[] = [];
  const seen = new Set<string>();

  for (const entry of input.expected) {
    const expected = normalizeVisibleText(entry.text);
    if (!expected || seen.has(expected)) continue;
    seen.add(expected);

    if (!actual.includes(expected)) {
      missing.push(entry.text);
      continue;
    }

    if (entry.truncated && !entry.allowedTruncation) {
      truncated.push(entry.text);
    }
  }

  return {
    viewport: input.viewport,
    sectionId: input.sectionId,
    missing,
    truncated,
  };
}

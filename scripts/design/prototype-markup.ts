export type PrototypeMarkupError = {
  path: string;
  message: string;
  code: string;
};

const SECTION_ATTRIBUTE =
  /data-section\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/g;
const CONTRACT_REFERENCE = "docs/prototype-contract.md";

export function collectSectionIds(html: string): string[] {
  const ids = new Set<string>();

  for (const match of html.matchAll(SECTION_ATTRIBUTE)) {
    const id = (match[1] ?? match[2] ?? match[3])?.trim();
    if (id) ids.add(id);
  }

  return [...ids];
}

export function validatePrototypeMarkup(
  html: string,
  expectedSectionIds: readonly string[],
  entryPath: string,
): PrototypeMarkupError[] {
  const present = new Set(collectSectionIds(html));
  const expected = [...new Set(expectedSectionIds)];

  if (present.size === 0) {
    return [
      {
        path: entryPath,
        message: `no [data-section] attributes found; add data-section="<section-id>" to every section root (see ${CONTRACT_REFERENCE}). Expected: ${expected.join(", ")}`,
        code: "section_markup_missing",
      },
    ];
  }

  const missing = expected.filter((id) => !present.has(id));
  if (missing.length === 0) return [];

  return [
    {
      path: entryPath,
      message: `missing [data-section] for: ${missing.join(", ")} (see ${CONTRACT_REFERENCE})`,
      code: "section_markup_incomplete",
    },
  ];
}

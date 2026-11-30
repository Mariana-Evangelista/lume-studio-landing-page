export type RulesSection = {
  id: string;
  type: string;
  order: number;
  copyKey: string;
  pageId?: string;
};

export type RulesSections = {
  global: RulesSection[];
  byPage: Record<string, RulesSection[]>;
};

export type RulesNotFound = Record<string, Record<string, string>>;

export type RulesList = {
  present: boolean;
  rules: string[];
};

function sectionBlock(rules: string, heading: string): string | undefined {
  const pattern = new RegExp(`^##\\s+${heading}\\s*$`, "im");
  const match = pattern.exec(rules);
  if (!match) return undefined;

  const start = match.index + match[0].length;
  const rest = rules.slice(start);
  const nextHeading = rest.search(/^##\s+/m);
  return nextHeading === -1 ? rest : rest.slice(0, nextHeading);
}

function tableCells(line: string): string[] | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) return undefined;

  return trimmed
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

function isSeparator(cells: readonly string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export function parseRulesList(rules: string): RulesList {
  const block = sectionBlock(rules, "Rules");
  if (block === undefined) return { present: false, rules: [] };

  const entries: string[] = [];
  const paragraph: string[] = [];
  let header: string[] | undefined;

  const flushParagraph = (): void => {
    if (paragraph.length === 0) return;
    entries.push(paragraph.join(" "));
    paragraph.length = 0;
  };

  for (const line of block.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }
    if (trimmed.startsWith("<!--")) continue;

    const cells = tableCells(trimmed);
    if (cells) {
      flushParagraph();
      if (!header) {
        header = cells.map((cell) => cell.toLowerCase());
        continue;
      }
      if (isSeparator(cells)) continue;

      const ruleIndex = header.indexOf("rule");
      const value = (ruleIndex === -1 ? cells[0] : cells[ruleIndex])?.trim();
      if (value) entries.push(value);
      continue;
    }

    const bullet = /^(?:[-*+]|\d+\.)\s+(.+)$/.exec(trimmed);
    if (bullet) {
      flushParagraph();
      entries.push(bullet[1]!.trim());
      continue;
    }

    if (/^#{1,6}\s/.test(trimmed)) continue;
    paragraph.push(trimmed);
  }

  flushParagraph();

  const normalized = entries
    .map((entry) => entry.replace(/\s+/g, " ").trim())
    .filter((entry) => entry.length > 0);

  return { present: true, rules: [...new Set(normalized)] };
}

function parseSectionRows(block: string): RulesSection[] {
  const sections: RulesSection[] = [];
  let pageId: string | undefined;
  let header: string[] | undefined;

  for (const line of block.split(/\r?\n/)) {
    const pageHeading = /^###\s+(.+?)\s*$/.exec(line.trim());
    if (pageHeading) {
      pageId = pageHeading[1]!.trim();
      header = undefined;
      continue;
    }

    const cells = tableCells(line);
    if (!cells || isSeparator(cells)) continue;

    if (!header) {
      header = cells.map((cell) => cell.toLowerCase());
      continue;
    }

    const idIndex = header.indexOf("id");
    const orderIndex = header.indexOf("order");
    if (idIndex === -1 || orderIndex === -1) continue;

    const id = cells[idIndex]?.trim();
    const order = Number(cells[orderIndex]);
    if (!id || !Number.isInteger(order) || order < 0) continue;

    const typeIndex = header.indexOf("type");
    const copyKeyIndex = header.indexOf("copykey");

    sections.push({
      id,
      type: (typeIndex === -1 ? id : cells[typeIndex]) || id,
      order,
      copyKey: (copyKeyIndex === -1 ? id : cells[copyKeyIndex]) || id,
      pageId,
    });
  }

  return sections;
}

export function parseRulesSections(rules: string): RulesSections {
  const block = sectionBlock(rules, "Sections");
  if (!block) return { global: [], byPage: {} };

  const parsed = parseSectionRows(block);
  const global = parsed.filter((section) => !section.pageId);
  const byPage: Record<string, RulesSection[]> = {};

  for (const section of parsed) {
    if (!section.pageId) continue;
    (byPage[section.pageId] ??= []).push(section);
  }

  return { global, byPage };
}

export function parseRulesNotFound(rules: string): RulesNotFound | undefined {
  const block = sectionBlock(rules, "404");
  if (!block) return undefined;

  const notFound: RulesNotFound = {};

  for (const line of block.split(/\r?\n/)) {
    const match = /^-\s*([^:]+):\s*(.+)$/.exec(line.trim());
    if (!match) continue;

    const locale = match[1]!.trim();
    const fields: Record<string, string> = {};
    for (const field of match[2]!.matchAll(/([A-Za-z][\w-]*)\s+"([^"]*)"/g)) {
      fields[field[1]!] = field[2]!;
    }

    if (Object.keys(fields).length > 0) notFound[locale] = fields;
  }

  return Object.keys(notFound).length > 0 ? notFound : undefined;
}

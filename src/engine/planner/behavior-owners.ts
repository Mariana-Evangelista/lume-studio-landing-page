import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { PageSpecV2 } from "../schemas/page-spec-v2";

export type BehaviorOwner = { pageId: string; sectionId: string };
export type BehaviorOwners = Record<string, BehaviorOwner>;

const STRUCTURAL_ATTRIBUTES = new Set([
  "data-section",
  "data-reveal",
  "data-drift",
  "data-testid",
  "data-theme",
]);
const GENERIC_ATTRIBUTES = new Set(["href", "class", "id", "role", "type", "name"]);

/**
 * Returns the specific interaction attribute a behavior targets. Structural and
 * motion markers are ignored, and the last specific attribute wins, so a header
 * hook such as `[data-nav] [data-drop-toggle]` maps to the dropdown itself.
 */
export function behaviorTargetAttributes(target: string): string[] {
  const attributes = [...target.matchAll(/\[\s*([a-zA-Z0-9_-]+)/g)]
    .map((match) => match[1]!.toLowerCase())
    .filter(
      (attribute) =>
        attribute.startsWith("data-") &&
        !GENERIC_ATTRIBUTES.has(attribute) &&
        !STRUCTURAL_ATTRIBUTES.has(attribute),
    );

  const last = attributes.at(-1);
  return last ? [last] : [];
}

/** Splits the prototype HTML into the markup chunk of every declared section. */
export function prototypeSectionChunks(
  html: string,
  sectionIds: readonly string[],
): Map<string, string> {
  const known = new Set(sectionIds);
  const positions = [...html.matchAll(/data-section="([a-zA-Z0-9_-]+)"/g)];
  const chunks = new Map<string, string>();

  for (let index = 0; index < positions.length; index += 1) {
    const position = positions[index]!;
    const sectionId = position[1]!;
    if (!known.has(sectionId)) continue;

    const start = position.index ?? 0;
    const end =
      index + 1 < positions.length ? (positions[index + 1]!.index ?? html.length) : html.length;
    chunks.set(sectionId, html.slice(start, end));
  }

  return chunks;
}

/**
 * Maps behaviors to the prototype section that contains their target markup, so
 * header interactions stay on the header task even when the behavior id never
 * mentions the section. Behaviors without a specific attribute stay global.
 */
export async function readPrototypeBehaviorOwners(options: {
  spec: PageSpecV2;
  root: string;
}): Promise<BehaviorOwners> {
  const owners: BehaviorOwners = {};
  const reference = options.spec.designReference;
  if (reference.type !== "prototype") return owners;

  const pages =
    options.spec.content.pages.length > 0
      ? options.spec.content.pages.map((page) => ({
          pageId: page.id,
          source: page.source ?? reference.entry,
          sectionIds: page.sections.map((section) => section.id),
        }))
      : [
          {
            pageId: "index",
            source: reference.entry,
            sectionIds: options.spec.content.sections.map((section) => section.id),
          },
        ];

  for (const page of pages) {
    const html = await readFile(join(options.root, reference.root, page.source), "utf8").catch(
      () => "",
    );
    if (!html) continue;

    const chunks = prototypeSectionChunks(html, page.sectionIds);

    for (const behavior of options.spec.behaviors) {
      if (owners[behavior.id]) continue;

      const attributes = behaviorTargetAttributes(behavior.target);
      if (attributes.length === 0) continue;

      const owner = [...chunks.entries()].find(([, chunk]) =>
        attributes.every((attribute) => chunk.includes(attribute)),
      );
      if (owner) owners[behavior.id] = { pageId: page.pageId, sectionId: owner[0] };
    }
  }

  return owners;
}

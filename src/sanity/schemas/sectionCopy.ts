import { defineArrayMember, defineField, type FieldDefinition } from "sanity";

import pageSpecJson from "../../../page-spec.json";
import type { SectionId } from "../../types/global";
import { SANITY_ALLOWLIST, SANITY_SECTION_IDS } from "../allowlist";
import { SECTION_FIELD_NAMES, SECTION_TITLES } from "../section-fields";

type CopyRecord = Record<string, unknown>;

interface FieldNode {
  readonly children: Map<string, FieldNode>;
  isArray: boolean;
  required: boolean;
}

const isCopyRecord = (value: unknown): value is CopyRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const createNode = (): FieldNode => ({
  children: new Map(),
  isArray: false,
  required: false,
});

/** PageSpec copy for one section, or an empty object when the spec drifts. */
const readSectionCopy = (sectionId: SectionId): CopyRecord => {
  const section = pageSpecJson.content.sections.find(
    (candidate) => candidate.id === sectionId,
  );
  return isCopyRecord(section?.copy) ? (section.copy as CopyRecord) : {};
};

/**
 * Collects every value a dot path reaches, fanning out across arrays. A field
 * that is present and non-empty in every element becomes required; an optional
 * field such as `plans[].badge` stays optional.
 */
const collectValues = (
  value: unknown,
  segments: readonly string[],
): readonly unknown[] => {
  if (segments.length === 0) return [value];

  const [segment, ...rest] = segments;
  if (segment === undefined || !isCopyRecord(value)) return [];

  const isArraySegment = segment.endsWith("[]");
  const key = isArraySegment ? segment.slice(0, -2) : segment;
  const next = value[key];

  if (isArraySegment) {
    return Array.isArray(next)
      ? next.flatMap((item) => collectValues(item, rest))
      : [];
  }

  return collectValues(next, rest);
};

/**
 * Builds the field tree for one section from its allowlist paths only. The
 * tree is the schema authority: no path outside `SANITY_ALLOWLIST` can appear
 * in the Studio, and no PageSpec structure outside it is exposed.
 */
const buildTree = (sectionId: SectionId, copy: CopyRecord): FieldNode => {
  const root = createNode();

  for (const path of SANITY_ALLOWLIST[sectionId].text) {
    const segments = path.split(".");
    let node = root;

    segments.forEach((rawSegment, index) => {
      const isArraySegment = rawSegment.endsWith("[]");
      const name = isArraySegment
        ? rawSegment.slice(0, -2)
        : rawSegment;

      const child = node.children.get(name) ?? createNode();
      child.isArray ||= isArraySegment;
      node.children.set(name, child);
      node = child;

      if (index === segments.length - 1) {
        const values = collectValues(copy, segments);
        node.required =
          values.length > 0 && values.every(isNonEmptyString);
      }
    });
  }

  return root;
};

const arrayItemName = (fieldName: string): string =>
  `${fieldName}Item`;

const buildFields = (node: FieldNode, initial: unknown): FieldDefinition[] =>
  [...node.children.entries()].map(([name, child]) => {
    const value = isCopyRecord(initial) ? initial[name] : undefined;

    if (child.isArray) {
      const length = Array.isArray(value) ? value.length : 0;
      // The resolver aligns arrays index for index, so the Studio must keep the
      // PageSpec element count instead of offering add/remove controls.
      if (length === 0) {
        return defineField({
          name,
          type: "array",
          of: [
            child.children.size === 0
              ? defineArrayMember({ type: "string" })
              : defineArrayMember({
                  name: arrayItemName(name),
                  type: "object",
                  fields: buildFields(child, undefined),
                }),
          ],
        });
      }

      if (child.children.size === 0) {
        return defineField({
          name,
          type: "array",
          of: [defineArrayMember({ type: "string" })],
          validation: (rule) => rule.min(length).max(length),
        });
      }

      return defineField({
        name,
        type: "array",
        of: [
          defineArrayMember({
            name: arrayItemName(name),
            type: "object",
            fields: buildFields(
              child,
              Array.isArray(value) ? value[0] : undefined,
            ),
          }),
        ],
        validation: (rule) => rule.min(length).max(length),
      });
    }

    if (child.children.size > 0) {
      return defineField({
        name,
        type: "object",
        fields: buildFields(child, value),
      });
    }

    return defineField({
      name,
      type: "string",
      validation: child.required ? (rule) => rule.required() : undefined,
    });
  });

/**
 * Projects a PageSpec copy object onto the allowlist tree, dropping every
 * non-editable field (image alts, card numbers, mobile-menu labels and the
 * like) before the value reaches the Studio.
 */
const projectValue = (node: FieldNode, value: unknown): unknown => {
  if (node.isArray) {
    if (!Array.isArray(value)) return [];

    return value.map((item) =>
      node.children.size === 0
        ? isNonEmptyString(item)
          ? item
          : undefined
        : projectObject(node, item),
    );
  }

  if (node.children.size > 0) {
    return projectObject(node, value);
  }

  return typeof value === "string" ? value : undefined;
};

const projectObject = (node: FieldNode, value: unknown): CopyRecord => {
  const source = isCopyRecord(value) ? value : {};
  const result: CopyRecord = {};

  for (const [name, child] of node.children) {
    const projected = projectValue(child, source[name]);
    if (projected !== undefined) result[name] = projected;
  }

  return result;
};

const TREES = Object.fromEntries(
  SANITY_SECTION_IDS.map((sectionId) => [
    sectionId,
    buildTree(sectionId, readSectionCopy(sectionId)),
  ]),
) as Record<SectionId, FieldNode>;

/** One Studio object field per allowlisted PageSpec section, in spec order. */
export const sectionCopyFields: FieldDefinition[] = SANITY_SECTION_IDS.map(
  (sectionId) =>
    defineField({
      name: SECTION_FIELD_NAMES[sectionId],
      title: SECTION_TITLES[sectionId],
      type: "object",
      options: { collapsible: true, collapsed: false },
      fields: buildFields(TREES[sectionId], readSectionCopy(sectionId)),
    }),
);

/**
 * Seeds a new `siteCopy` document with the current PageSpec copy, projected
 * onto the allowlist, so editors start from the shipped wording instead of an
 * empty form. Only allowlisted fields are included.
 */
export const siteCopyInitialValue = (): CopyRecord => ({
  _type: "siteCopy",
  ...Object.fromEntries(
    SANITY_SECTION_IDS.map((sectionId) => [
      SECTION_FIELD_NAMES[sectionId],
      projectObject(TREES[sectionId], readSectionCopy(sectionId)),
    ]),
  ),
});

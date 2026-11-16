import { pageSpec } from "../config/page-spec";

/**
 * Reads string copy for one section directly from the PageSpec, failing loudly
 * when a section or a required key is missing so components never render
 * invented or undefined copy.
 */
export const copyFromSpec = <Key extends string>(
  sectionId: string,
  keys: readonly Key[],
): Record<Key, string> => {
  const section = pageSpec.content.sections.find(({ id }) => id === sectionId);

  if (!section) {
    throw new Error(`Unknown page section: ${sectionId}`);
  }

  return keys.reduce(
    (copy, key) => {
      const value = section.copy[key];

      if (typeof value !== "string") {
        throw new Error(`Missing string copy for ${sectionId}.${key}`);
      }

      copy[key] = value;
      return copy;
    },
    {} as Record<Key, string>,
  );
};

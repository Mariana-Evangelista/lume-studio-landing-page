import { pageSpec } from "../config/page-spec";
import type { PageSpec, SectionCopyMap, SectionId } from "../types/page-spec";

/** Returns the PageSpec that was validated when the app loaded. */
export const getPageSpec = (): PageSpec => pageSpec;

/**
 * Resolves the requested copy keys for one section from page-spec.json.
 *
 * Values keep their declared shape, so arrays and nested copy objects stay
 * fully typed for the consuming copy module. The build-time schema guarantees
 * required keys exist; the runtime guard keeps the failure local and readable
 * if a key is ever removed before the schema runs.
 */
export const copyFromSpec = <
  Id extends SectionId,
  Key extends keyof SectionCopyMap[Id],
>(
  sectionId: Id,
  keys: readonly Key[],
): Pick<SectionCopyMap[Id], Key> => {
  const section = getPageSpec().content.sections.find(
    (candidate) => candidate.id === sectionId,
  );

  if (!section) {
    throw new Error(
      `Unknown page section "${sectionId}". Add it to content.sections in page-spec.json.`,
    );
  }

  const sectionCopy = section.copy as SectionCopyMap[Id];
  const resolved: Partial<SectionCopyMap[Id]> = {};

  for (const key of keys) {
    if (!Object.hasOwn(sectionCopy, key)) {
      throw new Error(
        `Missing string copy for ${sectionId}.${String(key)}. Add the key to content.sections in page-spec.json.`,
      );
    }

    resolved[key] = sectionCopy[key];
  }

  return resolved as Pick<SectionCopyMap[Id], Key>;
};

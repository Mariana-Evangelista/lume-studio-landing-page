import { pageSpec } from "../config/page-spec";
import {
  applySanityOverlay,
  EMPTY_SANITY_OVERLAY,
  resolveSanityOverlay,
} from "../sanity/resolver";
import type { PageSpec, SectionCopyMap, SectionId } from "../types/page-spec";
import type { SanityOverlay } from "../types/global";

/** Returns the PageSpec that was validated when the app loaded. */
export const getPageSpec = (): PageSpec => pageSpec;

/**
 * Resolved once, before any section copy module evaluates.
 *
 * Section modules import `copyFromSpec` from this module, so this top-level
 * await finishes first and the synchronous copy lookups below can apply
 * validated Sanity overrides without making the copy API async. The resolver
 * never throws: placeholder credentials, a failed fetch or a malformed document
 * all resolve to the empty overlay, which is the PageSpec default.
 */
const loadSanityOverlay = async (): Promise<SanityOverlay> => {
  try {
    return await resolveSanityOverlay();
  } catch (error) {
    console.warn(
      "[sanity] overlay unavailable, using PageSpec defaults",
      error,
    );
    return EMPTY_SANITY_OVERLAY;
  }
};

const sanityOverlay = await loadSanityOverlay();

/**
 * Resolves the requested copy keys for one section from page-spec.json.
 *
 * Values keep their declared shape, so arrays and nested copy objects stay
 * fully typed for the consuming copy module. The build-time schema guarantees
 * required keys exist; the runtime guard keeps the failure local and readable
 * if a key is ever removed before the schema runs.
 *
 * Allowlisted Sanity text is merged over the PageSpec defaults here, which is
 * the only place copy reaches a component. Anything Sanity cannot override, or
 * does not override, keeps the PageSpec value.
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
        `Missing copy for ${sectionId}.${String(key)}. Add the key to content.sections in page-spec.json.`,
      );
    }

    resolved[key] = sectionCopy[key];
  }

  return applySanityOverlay(
    sectionId,
    resolved as Pick<SectionCopyMap[Id], Key>,
    sanityOverlay,
  );
};

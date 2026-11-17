import type { SectionId, StructuredData } from "../page-spec";

export type * from "../page-spec";

/** Site-wide values derived from the validated PageSpec for the document shell. */
export interface SiteConfig {
  name: string;
  title: string;
  description: string;
  url: string;
  canonical: string;
  language: string;
  robots: string;
  keywords: readonly string[];
  ogImage: string;
  twitterCard: "summary_large_image";
  structuredData: readonly StructuredData[];
  themeColor: string;
}

/** Local asset metadata returned by Astro's `import.meta.glob` image imports. */
export interface LocalImageAsset {
  src: string;
  width: number;
  height: number;
  format: string;
}

/** Elements the shared page container may render as. */
export type ContainerElement =
  | "div"
  | "section"
  | "article"
  | "header"
  | "footer";

export interface ContainerProps {
  as?: ContainerElement;
  id?: string;
  class?: string;
}

export type SectionTone = "surface" | "warm";

export interface SectionProps {
  id: string;
  tone?: SectionTone;
  labelledby?: string;
  class?: string;
}

export type ButtonVariant = "primary" | "outline" | "light";

export type ButtonSize = "sm" | "md";

export interface ButtonProps {
  href?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  bookingCta?: boolean;
  type?: "button" | "submit" | "reset";
  target?: string;
  rel?: string;
  ariaLabel?: string;
  id?: string;
  class?: string;
}

export type EyebrowTone = "muted" | "primary";

export interface EyebrowProps {
  rule?: boolean;
  tone?: EyebrowTone;
  class?: string;
}

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface SectionHeadingProps {
  level?: HeadingLevel;
  eyebrow?: string;
  eyebrowTone?: EyebrowTone;
  eyebrowClass?: string;
  lead?: string;
  id?: string;
  class?: string;
  /** Replaces the default `max-w-xl` heading width when the design needs a different measure. */
  headingClass?: string;
}

/**
 * Server-only Sanity connection settings.
 *
 * The read token is optional (a public dataset needs none) and never leaves
 * server code, so it is never part of a value returned to a component.
 */
export interface SanityConfig {
  projectId: string;
  dataset: string;
  apiVersion: string;
  readToken?: string;
}

/**
 * One supporting-image slot Sanity is allowed to fill.
 *
 * `id` is also the `slot` value stored in the content document. The PageSpec
 * asset named by `pageSpecAssetId` stays the fallback, and `altPath` locates
 * the PageSpec alt text used when Sanity supplies no replacement alt.
 */
export interface SanityImageSlot {
  id: string;
  sectionId: SectionId;
  altPath: string;
  pageSpecAssetId: string;
  description: string;
}

/** A single string field, or a list of values aligned to an existing array. */
export type SanityTextKind = "text" | "list";

/** Fully colonized allowlist entry for one PageSpec section. */
export interface SanitySectionAllowlist {
  readonly text: readonly string[];
  readonly images: readonly SanityImageSlot[];
}

/** A supporting image resolved from Sanity, already shaped for rendering. */
export interface SanityOverlayImage {
  url: string;
  alt: string;
}

/**
 * Validated, allowlisted overrides ready to merge over PageSpec defaults.
 *
 * Text entries are keyed by `<sectionId>.<dot.path>`; the allowlist's `[]`
 * traversal marker is dropped from the key. A value is either one string or,
 * for an array path such as `classCards[].title`, one value per existing
 * element. Anything absent keeps the PageSpec default.
 */
export interface SanityOverlay {
  readonly text: Readonly<Record<string, string | readonly string[]>>;
  readonly images: Readonly<Record<string, SanityOverlayImage>>;
}

/** Seam that lets the resolver be exercised without network access. */
export interface ResolveSanityOverlayOptions {
  fetchDocument?: () => Promise<unknown | null>;
}

/**
 * Public connection settings handed to the embedded Studio island.
 *
 * Project id and dataset are not credentials; the read/write tokens stay in
 * server-side code and never reach the Studio bundle.
 */
export interface StudioSettings {
  projectId: string;
  dataset: string;
  apiVersion: string;
}

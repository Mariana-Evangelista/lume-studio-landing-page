import type { StructuredData } from "../page-spec";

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

export interface ButtonProps {
  href?: string;
  variant?: ButtonVariant;
  bookingCta?: boolean;
  type?: "button" | "submit" | "reset";
  target?: string;
  rel?: string;
  ariaLabel?: string;
  id?: string;
  class?: string;
}

export interface EyebrowProps {
  rule?: boolean;
  class?: string;
}

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface SectionHeadingProps {
  level?: HeadingLevel;
  eyebrow?: string;
  lead?: string;
  id?: string;
  class?: string;
}

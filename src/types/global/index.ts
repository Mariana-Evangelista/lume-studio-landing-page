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
  locale: string;
  robots: string;
  keywords: readonly string[];
  ogImage: string;
  twitterCard: "summary_large_image";
  structuredData: readonly StructuredData[];
  themeColor: string;
}

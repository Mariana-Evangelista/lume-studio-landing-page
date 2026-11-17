import type { SiteConfig } from "../types/global";
import { pageSpec } from "./page-spec";

export const site: SiteConfig = {
  name: pageSpec.project.name,
  title: pageSpec.seo.title,
  description: pageSpec.seo.description,
  url: pageSpec.project.baseUrl,
  canonical: pageSpec.seo.canonical,
  language: pageSpec.project.language,
  robots: pageSpec.seo.robots,
  keywords: pageSpec.seo.keywords,
  ogImage: pageSpec.seo.ogImage,
  twitterCard: "summary_large_image",
  structuredData: pageSpec.seo.structuredData,
  themeColor: pageSpec.brand.tokens.colors.surface,
};

/** Social cards require a landscape image regardless of the source asset's aspect ratio. */
export const OG_IMAGE = {
  width: 1200,
  height: 630,
} as const;

/**
 * Social crawlers do not crop portrait images, so each PageSpec source is paired
 * with a committed 1200x630 derivative named `<source>-og.<ext>`.
 */
export const ogImagePath = site.ogImage.replace(/(\.[^./]+)$/, "-og$1");

export const absoluteUrl = (path: string): string =>
  new URL(path, site.url).href;

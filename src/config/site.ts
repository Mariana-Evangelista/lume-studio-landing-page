import type { SiteConfig } from "../types/global";
import { pageSpec } from "./page-spec";

export const site: SiteConfig = {
  name: pageSpec.project.name,
  title: pageSpec.seo.title,
  description: pageSpec.seo.description,
  url: pageSpec.project.baseUrl,
  canonical: pageSpec.seo.canonical,
  language: pageSpec.project.language,
  locale: pageSpec.project.language.replace("-", "_"),
  robots: pageSpec.seo.robots,
  keywords: pageSpec.seo.keywords,
  ogImage: pageSpec.seo.ogImage,
  twitterCard: "summary_large_image",
  structuredData: pageSpec.seo.structuredData,
  themeColor: pageSpec.brand.tokens.colors.surface,
};

export const absoluteUrl = (path: string): string =>
  new URL(path, site.url).href;

/**
 * Site-wide constants used by layouts, metadata, robots.txt, and the sitemap.
 * Keeping them in one module prevents the canonical URL and social metadata
 * from drifting apart as the landing page evolves.
 */
export const site = {
  name: "ACME",
  title: "ACME — Build faster",
  description: "The platform for teams that want to deliver faster.",
  url: "https://acme.dev",
  locale: "en_US",
  language: "en",
  robots: "index,follow",
  keywords: [] as string[],
  themeColor: "#011526",
  ogImage: {
    path: "/assets/images/hero.png",
    alt: "The ACME product dashboard",
    width: 1200,
    height: 800,
    type: "image/png",
  },
  twitterCard: "summary_large_image",
} as const;

export const absoluteUrl = (path: string): string =>
  new URL(path, site.url).href;

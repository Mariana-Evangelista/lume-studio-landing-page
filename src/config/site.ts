export const site = {
  name: "Lume Studio - Pilates",
  title: "Lume Studio - Pilates",
  description: "Pilates that meets you where you are.",
  url: "https://lumestudio.mevangelista.com",
  defaultLocale: "en",
  locales: ["en"],
  isMultilingual: false,
  locale: "en",
  language: "en",
  robots: "noindex,nofollow",
  keywords: [],
  themeColor: "#8c5b3e",
  ogImage: {
    path: "/og.png",
    alt: "Lume Studio - Pilates",
    width: 1200,
    height: 630,
    type: "image/png",
  },
  twitterCard: "summary_large_image",
} as const;

export type SiteConfig = typeof site;

export function absoluteUrl(path: string): string {
  return new URL(path, site.url).href;
}

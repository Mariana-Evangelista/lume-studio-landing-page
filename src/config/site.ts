export const site = {
  name: "ACME SaaS",
  title: "ACME SaaS",
  description: "The platform for teams that want to deliver faster.",
  url: "https://acme.com",
  language: "en",
  locale: "en",
  defaultLocale: "en",
  locales: ["en"],
  isMultilingual: false,
  robots: "index,follow",
  keywords: [],
  themeColor: "#2563eb",
  ogImage: {
    path: "/og.png",
    alt: "ACME SaaS",
    width: 1200,
    height: 630,
    type: "image/png",
  },
  twitterCard: "summary_large_image",
} as const;

export const absoluteUrl = (path: string): string =>
  new URL(path, site.url).href;

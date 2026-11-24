import type { SiteContent } from "./types";

/**
 * Placeholder product copy for the static template. Real projects replace this
 * file through `npm run content:materialize`; keep it free of PageSpec types.
 */
export const siteContent = {
  hero: {
    eyebrow: "ACME SaaS",
    headline: "Build faster",
    subheadline: "The platform for teams that want to deliver faster.",
    ctaLabel: "See what is included",
  },
  features: {
    heading: "Built for modern teams",
    items: [
      {
        title: "Focus on the work",
        description: "Keep your team aligned around what matters most.",
      },
      {
        title: "Ship with confidence",
        description:
          "Simple workflows that help you move from idea to release.",
      },
    ],
  },
  notFound: {
    title: "Page not found",
    description: "The page you are looking for does not exist or has moved.",
    backHome: "Back to home",
  },
} as const satisfies SiteContent;

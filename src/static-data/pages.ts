import type { PageDefinition } from "./types";

export const pages = [
  {
    id: "index",
    path: "/",
    name: "Lume Studio - Pilates",
    sections: [
      "header",
      "hero",
      "about-introduction",
      "about-classes",
      "about-first-visit",
      "about-instructors",
      "about-testimonials",
      "pricing",
      "faq",
      "visit-details",
      "footer",
    ],
    locale: "en",
  },
] as const satisfies readonly PageDefinition[];

export const defaultPage = pages[0];

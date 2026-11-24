import type { PageDefinition } from "./types";

export const pages = [
  {
    id: "home",
    path: "/",
    name: "ACME SaaS",
    sections: ["hero", "features"],
    locale: "en",
  },
] as const satisfies readonly PageDefinition[];

export const defaultPage = pages[0];

// @ts-check
import { defineConfig } from "astro/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import sanity from "@sanity/astro";
import tailwindcss from "@tailwindcss/vite";

const require = createRequire(import.meta.url);

const hoistedNodeModules = resolve(
  dirname(require.resolve("@astrojs/react")),
  "../../..",
);

export default defineConfig({
  output: "static",

  adapter: vercel(),

  integrations: [
    sanity({
      projectId: "zpus3dpa",
      dataset: "production",
      apiVersion: "2026-01-01",
      useCdn: false,
      studioBasePath: "/admin",
      studioRouterHistory: "hash",
    }),
    react(),
  ],

  markdown: {
    syntaxHighlight: false,
  },

  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
      ],
    },
  },

  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        "@sanity/astro/studio/studio-component": "@sanity/astro/studio/studio-component.tsx",
      },
    },
    server: {
      fs: {
        allow: [".", hoistedNodeModules],
      },
    },
  },
});

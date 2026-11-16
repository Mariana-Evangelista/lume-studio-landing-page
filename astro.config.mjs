// @ts-check
import { defineConfig } from "astro/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";

const require = createRequire(import.meta.url);

const hoistedNodeModules = resolve(
  dirname(require.resolve("@astrojs/react")),
  "../../..",
);

export default defineConfig({
  output: "server",

  adapter: node({ mode: "standalone" }),

  integrations: [react()],

  compressHTML: true,

  prefetch: {
    prefetchAll: true,
    defaultStrategy: "hover",
  },

  markdown: {
    syntaxHighlight: false,
  },

  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "object-src 'none'",
        "img-src 'self' data:",
        "font-src 'self'",
        "media-src 'self'",
        "connect-src 'self'",
      ],
    },
  },

  vite: {
    plugins: [tailwindcss()],
    server: {
      fs: {
        allow: [".", hoistedNodeModules],
      },
    },
  },
});

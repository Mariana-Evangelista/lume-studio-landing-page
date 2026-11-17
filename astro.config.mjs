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
  site: "https://lumestudio.mevangelista.com",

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
      algorithm: "SHA-256",
      // Astro owns script-src and style-src: it adds the generated hashes for
      // every inline script and style it emits. Listing them here would
      // replace that behaviour and drop the hashes.
      // frame-ancestors is omitted because browsers ignore it in meta CSP;
      // clickjacking protection belongs in the host X-Frame-Options header.
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
        "img-src 'self' data: https://cdn.sanity.io",
        "font-src 'self' https://cdn.sanity.io https://design-system-static.sanity.io",
        "media-src 'self'",
        // The embedded Studio at /admin talks to the Sanity API from the
        // browser. Site pages only read Sanity on the server.
        "connect-src 'self' https://*.sanity.io https://*.api.sanity.io wss://*.api.sanity.io",
      ],
      scriptDirective: {
        resources: ["'self'"],
      },
      styleDirective: {
        resources: ["'self'"],
      },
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

// @ts-check
import { defineConfig } from "astro/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";

const require = createRequire(import.meta.url);

const hoistedNodeModules = resolve(
  dirname(require.resolve("@astrojs/react")),
  "../../..",
);

function devImageCachePlugin() {
  return {
    name: "dev-image-cache",
    apply: "serve",
    /** @param {import("vite").ViteDevServer} server */
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith("/_image")) {
          next();
          return;
        }

        const setHeader = response.setHeader.bind(response);
        response.setHeader = (name, value) =>
          String(name).toLowerCase() === "cache-control"
            ? setHeader(name, "no-store")
            : setHeader(name, value);

        next();
      });
    },
  };
}

export default defineConfig({
  output: "static",

  integrations: [react()],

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
        "media-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
      ],
    },
  },

  vite: {
    plugins: [devImageCachePlugin(), tailwindcss()],
    server: {
      fs: {
        allow: [".", hoistedNodeModules],
      },
      watch: {
        ignored: ["**/.sanity-staging/**", "**/.sanity-backup/**"],
      },
    },
  },
});

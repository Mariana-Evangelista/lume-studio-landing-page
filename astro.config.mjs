// @ts-check
import { loadEnvFile } from "node:process";

import { defineConfig } from "astro/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { existsSync, mkdirSync, realpathSync, symlinkSync } from "node:fs";

import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import sanity from "@sanity/astro";
import tailwindcss from "@tailwindcss/vite";

import { withoutStudioRoute } from "./src/sanity/studio/without-studio-route.ts";

try {
  loadEnvFile();
} catch {
  // No .env file is valid; the environment can come from the host.
}

const { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } = await import(
  "./src/sanity/config.ts"
);

const require = createRequire(import.meta.url);

const hoistedNodeModules = resolve(
  dirname(require.resolve("@astrojs/react")),
  "../../..",
);

function windowsModulesJunction() {
  return {
    name: "windows-modules-junction",
    hooks: {
      "astro:build:generated": () => {
        if (process.platform !== "win32") return;

        const modules = resolve("node_modules");
        const realModules = realpathSync(modules);
        if (realModules === modules) return;

        const functionFolder = resolve(".vercel/output/functions/_render.func");
        const destination = resolve(functionFolder, "node_modules");
        if (existsSync(destination)) return;

        mkdirSync(functionFolder, { recursive: true });
        symlinkSync(realModules, destination, "junction");
      },
    },
  };
}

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

  adapter: vercel(),

  integrations: [
    withoutStudioRoute(
      sanity({
        projectId: SANITY_PROJECT_ID,
        dataset: SANITY_DATASET,
        apiVersion: SANITY_API_VERSION,
        useCdn: false,
        studioBasePath: "/admin",
        studioRouterHistory: "hash",
      }),
    ),
    react(),
    windowsModulesJunction(),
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
        "media-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
      ],
    },
  },

  vite: {
    plugins: [devImageCachePlugin(), tailwindcss()],
    optimizeDeps: {
      include: [
        "react/compiler-runtime",
        "react/jsx-runtime",
        "@sanity/visual-editing/react",
      ],
    },
    resolve: {
      alias: {
        "@sanity/astro/studio/studio-component": "@sanity/astro/studio/studio-component.tsx",
      },
    },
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

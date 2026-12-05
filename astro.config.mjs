// @ts-check
import "dotenv/config";

import { defineConfig } from "astro/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { existsSync, mkdirSync, realpathSync, symlinkSync } from "node:fs";

import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import sanity from "@sanity/astro";
import tailwindcss from "@tailwindcss/vite";

import { withoutStudioRoute } from "./src/sanity/studio/without-studio-route.ts";

const pageSpecSanity = {
  projectId: "zpus3dpa",
  apiVersion: "2026-01-01",
  datasets: {
    development: "develop",
    production: "production",
  },
};

const isProduction = process.env.NODE_ENV === "production";

const sanityProjectId =
  process.env.PUBLIC_SANITY_PROJECT_ID ??
  process.env.SANITY_PROJECT_ID ??
  pageSpecSanity.projectId;

const sanityDataset =
  process.env.PUBLIC_SANITY_DATASET ??
  process.env.SANITY_DATASET ??
  pageSpecSanity.datasets[isProduction ? "production" : "development"];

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

export default defineConfig({
  output: "static",

  adapter: vercel(),

  integrations: [
    withoutStudioRoute(
      sanity({
        projectId: sanityProjectId,
        dataset: sanityDataset,
        apiVersion: pageSpecSanity.apiVersion,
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

// vitest.config.ts
import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    exclude: [
      "node_modules/**",
      "dist/**",
      ".astro/**",
      "tests/example.spec.ts",
      "tests/visual/**",
    ],
  },
  
});
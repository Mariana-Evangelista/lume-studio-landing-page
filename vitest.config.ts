import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/engine/unit/**/*.test.ts", ],
    exclude: [
      "node_modules/**",
      "dist/**",
      ".astro/**",
      "tests/integration/**/*.test.ts",
      "tests/example.spec.ts",
      "tests/visual/**",
    ],
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 30_000,
  },
  
});
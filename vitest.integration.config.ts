import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/engine/integration/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
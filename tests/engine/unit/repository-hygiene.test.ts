import { stat } from "node:fs/promises";
import { join } from "node:path";
import fg from "fast-glob";
import { describe, expect, it } from "vitest";

const SCANNED_ROOTS = ["src/**/*", "scripts/**/*", "tests/**/*"] as const;

describe("repository hygiene", () => {
  it("keeps source, scripts and tests free of empty files", async () => {
    const root = process.cwd();
    const files = await fg([...SCANNED_ROOTS], {
      cwd: root,
      onlyFiles: true,
      dot: true,
      ignore: ["**/node_modules/**", "**/dist/**", "**/.astro/**", "**/.mastra/**"],
    });
    const empty: string[] = [];

    for (const file of files) {
      const info = await stat(join(root, file));
      if (info.size === 0) empty.push(file.replaceAll("\\", "/"));
    }

    expect(empty).toEqual([]);
    expect(files.map((file) => file.replaceAll("\\", "/"))).not.toContain(
      "tests/utils/navigation.ts",
    );
  });
});

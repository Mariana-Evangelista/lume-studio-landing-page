import { stat } from "node:fs/promises";
import { join } from "node:path";
import fg from "fast-glob";
import { describe, expect, it } from "vitest";

describe("repository hygiene", () => {
  it("keeps the test tree free of empty files", async () => {
    const root = process.cwd();
    const files = await fg("tests/**/*", {
      cwd: root,
      onlyFiles: true,
      dot: true,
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

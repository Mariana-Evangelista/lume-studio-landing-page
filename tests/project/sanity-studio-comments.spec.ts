import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("disables Sanity Comments to avoid the paid add-on dataset", async () => {
  const source = await readFile(join(process.cwd(), "sanity.config.ts"), "utf8");
  expect(source).toMatch(/comments\s*:\s*\{\s*enabled\s*:\s*false\s*\}/);
});

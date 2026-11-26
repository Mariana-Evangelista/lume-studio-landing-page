import { readFile } from "node:fs/promises";
import fg from "fast-glob";
import { describe, expect, it } from "vitest";

const SCAN_PATTERNS = ["src/mastra/**/*.ts", "scripts/design/**/*.ts"];
const FUNCTION_EVALUATE = /page\.evaluate\(\s*(?:async\s*)?\(/;
const NAME_SHIM = "installEsbuildNameShim";

async function filesWithFunctionEvaluate(): Promise<string[]> {
  const files = await fg(SCAN_PATTERNS, { dot: true });
  const offenders: string[] = [];

  for (const file of files) {
    const source = await readFile(file, "utf8");
    if (FUNCTION_EVALUATE.test(source) && !source.includes(NAME_SHIM)) {
      offenders.push(file.replaceAll("\\", "/"));
    }
  }

  return offenders;
}

describe("page.evaluate safety under tsx", () => {
  it("installs the esbuild name shim before evaluating functions in the page", async () => {
    const offenders = await filesWithFunctionEvaluate();
    const detail =
      offenders.length > 0
        ? `These files call page.evaluate with a function but never install the shim, so tsx's __name helper fails inside the page:\n${offenders.join("\n")}`
        : "";

    expect(offenders, detail).toEqual([]);
  });
});

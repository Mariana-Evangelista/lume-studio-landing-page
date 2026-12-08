import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PRODUCT_KEEP_PATHS,
  WORKFLOW_REMOVE_PATHS,
  WORKFLOW_SCRIPT_FILES,
} from "../../../../src/engine/eject/plan";

const ROOT = resolve(process.cwd());

function scriptEntries(): string[] {
  return readdirSync(join(ROOT, "scripts"), { withFileTypes: true }).map(
    (entry) => `scripts/${entry.name}`,
  );
}

describe("eject script inventory", () => {
  it("classifies every scripts entry as a product or workflow path", () => {
    const product = new Set<string>(PRODUCT_KEEP_PATHS.filter((path) => path.startsWith("scripts/")));
    const workflow = new Set<string>(
      WORKFLOW_REMOVE_PATHS.filter((path) => path.startsWith("scripts/")),
    );

    for (const entry of scriptEntries()) {
      expect(product.has(entry) || workflow.has(entry), `${entry} is not classified`).toBe(true);
      expect(product.has(entry) && workflow.has(entry), `${entry} is classified twice`).toBe(false);
    }
  });

  it("removes every workflow script file", () => {
    const removed = new Set(WORKFLOW_REMOVE_PATHS);

    for (const path of WORKFLOW_SCRIPT_FILES) {
      expect(removed.has(path), `${path} is missing from WORKFLOW_REMOVE_PATHS`).toBe(true);
    }
  });
});

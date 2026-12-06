import { access, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { checkCopy, promoteCopy } from "../../src/sanity/cli/copy";

function document(headline: string) {
  return {
    pages: {
      index: {
        sections: {
          hero: { headline },
        },
      },
    },
  };
}

async function root(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "sanity-copy-"));
  await mkdir(join(path, "out"), { recursive: true });
  return path;
}

test.describe("sanity copy promotion", () => {
  test("writes approved copy and preserves non-owned fields", async () => {
    const path = await root();
    const result = await promoteCopy({
      root: path,
      client: { fetch: async () => document("A new hero headline") },
      contentPath: "out/site-content.ts",
    });

    expect(result.changed).toBe(true);
    const source = await readFile(join(path, "out/site-content.ts"), "utf8");
    expect(source).toContain("A new hero headline");
    expect(source).toContain("Lume Studio | Pilates in Austin");
    expect(source).toContain("#about-introduction");
  });

  test("dry-run does not write and a second run is idempotent", async () => {
    const path = await root();
    const dry = await promoteCopy({
      root: path,
      client: { fetch: async () => document("Dry headline") },
      contentPath: "out/site-content.ts",
      dryRun: true,
    });
    expect(dry.changed).toBe(true);
    await expect(access(join(path, "out/site-content.ts"))).rejects.toThrow();

    await promoteCopy({
      root: path,
      client: { fetch: async () => document("Stable headline") },
      contentPath: "out/site-content.ts",
    });
    const second = await promoteCopy({
      root: path,
      client: { fetch: async () => document("Stable headline") },
      contentPath: "out/site-content.ts",
    });
    expect(second.changed).toBe(false);
  });

  test("checkCopy reports drift", async () => {
    const path = await root();
    const result = await checkCopy({
      root: path,
      client: { fetch: async () => document("Drift headline") },
      contentPath: "out/site-content.ts",
    });
    expect(result.changed).toBe(true);
  });

  test("strict mode rejects a field that falls back", async () => {
    const path = await root();
    await expect(
      promoteCopy({
        root: path,
        client: { fetch: async () => document("x".repeat(200)) },
        contentPath: "out/site-content.ts",
        strict: true,
      }),
    ).rejects.toThrow("fell back");
  });

  test("refuses to run with a prototype copy unless forced", async () => {
    const path = await root();
    await mkdir(join(path, "prototype"), { recursive: true });
    await writeFile(join(path, "prototype/copy.json"), "{}");

    await expect(
      promoteCopy({
        root: path,
        client: { fetch: async () => document("Forced headline") },
        contentPath: "out/site-content.ts",
      }),
    ).rejects.toThrow("prototype/copy.json");
  });
});

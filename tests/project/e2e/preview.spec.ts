import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { site } from "../../../src/config/site";
import { indexPageCopy } from "../../../src/static-data";

type RenderEntry = {
  readonly default: {
    readonly fetch: (request: Request) => Promise<Response>;
  };
};

async function loadRenderEntry(): Promise<RenderEntry> {
  const entryPath = join(
    process.cwd(),
    ".vercel",
    "output",
    "functions",
    "_render.func",
    ".vercel",
    "output",
    "server",
    "entry.mjs",
  );

  return (await import(pathToFileURL(entryPath).href)) as RenderEntry;
}

test("preview surface rejects visitors without a session", async ({ request }) => {
  const response = await request.get("/preview", {
    failOnStatusCode: false,
    maxRedirects: 0,
  });

  expect(response.status()).toBe(404);
  expect(response.headers()["set-cookie"]).toBeUndefined();
  expect(await response.text()).not.toContain(indexPageCopy.hero.headline);
});

test("preview handler returns a no-store 404 without a session", async () => {
  const entry = await loadRenderEntry();
  const response = await entry.default.fetch(new Request(`${site.url}/preview`));

  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-robots-tag")).toBe("noindex");
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(await response.text()).toBe("");
});

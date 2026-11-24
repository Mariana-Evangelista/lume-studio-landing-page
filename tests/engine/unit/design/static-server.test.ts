import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { startStaticServer } from "../../../../scripts/design/static-server";

const ARTEFACTS = join(__dirname, "../../fixtures/prototype/artefacts");

describe("startStaticServer", () => {
  it("serves HTML, CSS and JSON with the right content types", async () => {
    const server = await startStaticServer({ root: ARTEFACTS });
    try {
      const html = await fetch(`${server.url}/`);
      expect(html.status).toBe(200);
      expect(html.headers.get("content-type")).toContain("text/html");
      expect(await html.text()).toContain('data-section="hero"');

      const css = await fetch(`${server.url}/styles.css`);
      expect(css.status).toBe(200);
      expect(css.headers.get("content-type")).toContain("text/css");

      const script = await fetch(`${server.url}/script.js`);
      expect(script.status).toBe(200);
      expect(script.headers.get("content-type")).toContain("javascript");
    } finally {
      await server.close();
    }
  });

  it("returns 404 for missing files and path traversal", async () => {
    const server = await startStaticServer({ root: ARTEFACTS });
    try {
      const missing = await fetch(`${server.url}/does-not-exist`);
      expect(missing.status).toBe(404);

      const traversal = await fetch(`${server.url}/%2e%2e%2f%2e%2e%2fpackage.json`);
      expect(traversal.status).toBe(404);
    } finally {
      await server.close();
    }
  });

  it("supports HEAD without a body", async () => {
    const server = await startStaticServer({ root: ARTEFACTS });
    try {
      const response = await fetch(`${server.url}/`, { method: "HEAD" });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("");
    } finally {
      await server.close();
    }
  });

  it("rejects unsupported methods", async () => {
    const server = await startStaticServer({ root: ARTEFACTS });
    try {
      const response = await fetch(`${server.url}/`, { method: "POST" });
      expect(response.status).toBe(405);
    } finally {
      await server.close();
    }
  });

  it("closes the listener", async () => {
    const server = await startStaticServer({ root: ARTEFACTS });
    await server.close();

    await expect(fetch(`${server.url}/`)).rejects.toThrow();
  });
});

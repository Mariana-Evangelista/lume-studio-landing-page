import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkLinks } from "../../../../scripts/checks/check-links";

async function fixture(
  options: {
    html?: string;
    adminHtml?: string;
    baseUrl?: string;
    spec?: boolean;
    layout?: "dist" | "client";
  } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "links-check-"));
  const built = options.layout === "client" ? join(root, "dist", "client") : join(root, "dist");
  await mkdir(built, { recursive: true });

  if (options.spec !== false) {
    await writeFile(
      join(root, "page-spec.json"),
      JSON.stringify({ project: { baseUrl: options.baseUrl ?? "https://example.com" } }),
    );
  }

  await writeFile(
    join(built, "index.html"),
    options.html ??
      `<a href="https://tally.so/r/abc" target="_blank" rel="noopener noreferrer">Book <span class="sr-only">(opens in a new tab)</span></a>`,
  );

  if (options.adminHtml) {
    await mkdir(join(built, "admin"), { recursive: true });
    await writeFile(join(built, "admin", "index.html"), options.adminHtml);
  }

  return root;
}

describe("checkLinks", () => {
  it("accepts external links with target, rel and an accessible hint", async () => {
    const root = await fixture();
    try {
      expect((await checkLinks({ root })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires a new tab target", async () => {
    const root = await fixture({
      html: `<a href="https://tally.so/r/abc" rel="noopener noreferrer">Book (opens in a new tab)</a>`,
    });
    try {
      const result = await checkLinks({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "external_link_target")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires noopener and noreferrer", async () => {
    const root = await fixture({
      html: `<a href="https://tally.so/r/abc" target="_blank" rel="noopener">Book (opens in a new tab)</a>`,
    });
    try {
      const result = await checkLinks({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "external_link_rel")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires an accessible new-tab hint", async () => {
    const root = await fixture({
      html: `<a href="https://tally.so/r/abc" target="_blank" rel="noopener noreferrer">Book</a>`,
    });
    try {
      const result = await checkLinks({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "external_link_hint")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores same-origin absolute links", async () => {
    const root = await fixture({
      html: `<a href="https://example.com/about">About</a>`,
    });
    try {
      expect((await checkLinks({ root })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores the private editorial route", async () => {
    const root = await fixture({
      adminHtml: `<a href="https://sanity.io">Sanity</a>`,
    });
    try {
      expect((await checkLinks({ root })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("scans a hybrid build under dist/client", async () => {
    const root = await fixture({
      layout: "client",
      adminHtml: `<a href="https://sanity.io">Sanity</a>`,
    });
    try {
      expect((await checkLinks({ root })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("scopes the check to one section", async () => {
    const root = await fixture({
      html: [
        '<section data-section="hero"><a href="https://tally.so/r/abc" target="_blank" rel="noopener noreferrer">Book (opens in a new tab)</a></section>',
        '<section data-section="footer"><a href="https://x.com/acme">Social</a></section>',
      ].join(""),
    });
    try {
      expect((await checkLinks({ root, sectionId: "hero" })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails when the requested section is absent", async () => {
    const root = await fixture();
    try {
      const result = await checkLinks({ root, sectionId: "missing" });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "section_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports missing built HTML", async () => {
    const root = await mkdtemp(join(tmpdir(), "links-check-empty-"));
    try {
      const result = await checkLinks({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "html_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

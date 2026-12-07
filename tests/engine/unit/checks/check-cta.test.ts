import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCta } from "../../../../scripts/checks/check-cta";

type Manifest = {
  sections: Array<{
    id: string;
    ctas: Array<{ text: string; href: string; kind: "link" | "button" }>;
  }>;
};

async function fixture(
  options: {
    manifest?: Manifest;
    html?: string;
  } = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "cta-check-"));
  await mkdir(join(root, ".workflow", "design-manifests"), { recursive: true });
  await mkdir(join(root, "dist"), { recursive: true });

  const manifest =
    options.manifest ??
    ({
      sections: [
        {
          id: "hero",
          ctas: [{ text: "Book a trial", href: "#pricing", kind: "link" }],
        },
      ],
    } satisfies Manifest);

  await writeFile(
    join(root, ".workflow", "design-manifests", "index.json"),
    JSON.stringify(manifest),
  );
  await writeFile(
    join(root, "dist", "index.html"),
    options.html ??
      `<section data-section="hero"><a data-cta href="#pricing"><span>Book a trial</span></a></section>`,
  );

  return root;
}

describe("checkCta", () => {
  it("accepts the prototype CTAs", async () => {
    const root = await fixture();
    try {
      expect((await checkCta({ root })).success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a CTA that the prototype does not declare", async () => {
    const root = await fixture({
      html: `<section data-section="hero"><a data-cta href="#pricing"><span>Book a trial</span></a><a data-cta href="#faq"><span>Book now</span></a></section>`,
    });
    try {
      const result = await checkCta({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "cta_extra")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a missing prototype CTA", async () => {
    const root = await fixture({
      html: `<section data-section="hero"><p>No CTA</p></section>`,
    });
    try {
      const result = await checkCta({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "cta_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a CTA in a section without prototype evidence", async () => {
    const root = await fixture({
      manifest: { sections: [{ id: "faq", ctas: [] }] },
      html: `<section data-section="faq"><a data-cta href="#pricing"><span>Book a trial</span></a></section>`,
    });
    try {
      const result = await checkCta({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "cta_extra")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("warns when only the destination changed", async () => {
    const root = await fixture({
      html: `<section data-section="hero"><a data-cta href="https://example.com"><span>Book a trial</span></a></section>`,
    });
    try {
      const result = await checkCta({ root });
      expect(result.success).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails when the design manifest is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "cta-check-empty-"));
    try {
      const result = await checkCta({ root });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.errors.some((error) => error.code === "manifest_missing")).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
